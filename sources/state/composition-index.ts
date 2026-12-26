import {
  ANIMATION_CONFIGS,
  FRAME_SIZE,
  STANDARD_ANIMATION_FRAMES_PER_ROW,
} from "./constants.ts";
import type { CustomAnimationDefinition } from "../custom-animations.ts";
import type { CustomAreaItem, DrawCall } from "../canvas/renderer.ts";
import type { Selections } from "./state.ts";

type SpriteUse = {
  kind: "standard" | "custom-animation-area";
  itemId: string;
  name?: string;
  variant: string | null;
  layerNum: number;
  zPos: number;
  animation: string;
  yPos?: number;
  needsRecolor?: boolean;
  recolors?: DrawCall["recolors"];
  sourceRect?: { x: 0; y: 0; width: number; height: number };
  destinationRect?: { x: 0; y: number; width: number; height: number };
  frameGrid?: { columns: number; rows: number; frameSize: number };
  area?: string;
  areaLayerType?: CustomAreaItem["type"];
  compositeOrder: number;
};

type IndexedSprite = {
  name: string;
  path: string;
  uses: SpriteUse[];
};

export type CompositionIndexInput = {
  bodyType: string;
  selections: Selections;
  width: number;
  height: number;
  drawCalls: readonly DrawCall[];
  customAreaItems: Readonly<Record<string, readonly CustomAreaItem[]>>;
  customAnimationYPositions: Readonly<Record<string, number>>;
  customAnimationDefinitions: Readonly<
    Record<string, CustomAnimationDefinition>
  >;
};

export type CompositionIndex = {
  format: "universal-lpc-composition-index";
  version: 2;
  image: string;
  bodyType: string;
  selections: Selections;
  sourceRoot: "spritesheets/";
  composition: {
    width: number;
    height: number;
    coordinateSpace: "pixels-from-top-left";
    frameSize: number;
    standardFramesPerRow: number;
    standardAnimations: Record<
      string,
      {
        sourceFolder: string;
        yOffset: number;
        row: number;
        directions: number;
        frameCycle: readonly number[];
      }
    >;
    zOrder: "ascending";
  };
  files: Record<string, IndexedSprite>;
  customAnimationAreas: Record<
    string,
    {
      x: 0;
      y: number;
      width: number;
      height: number;
      frameSize: number;
      frames: string[][];
      sourceSingleAnimation?: boolean;
      layers: SpriteUse[];
    }
  >;
  externalImages: Array<{
    kind: "uploaded-image";
    itemId: string;
    layerNum: number;
    zPos: number;
    animation: string;
    yPos: number;
    destinationRect: { x: 0; y: number; width: number; height: number };
    embeddedInImage: true;
  }>;
};

function getRelativeSpritePath(spritePath: string): string {
  const prefix = "spritesheets/";
  if (!spritePath.startsWith(prefix) || !spritePath.endsWith(".svg")) {
    throw new Error(`Unexpected sprite source path: ${spritePath}`);
  }
  return spritePath.slice(prefix.length);
}

function getSpriteName(relativePath: string): string {
  const filename = relativePath.slice(relativePath.lastIndexOf("/") + 1);
  return filename.slice(0, -".svg".length);
}

function getOrCreateIndexedSprite(
  files: Map<string, IndexedSprite>,
  spritePath: string,
): IndexedSprite {
  const path = getRelativeSpritePath(spritePath);
  let sprite = files.get(path);
  if (!sprite) {
    sprite = { name: getSpriteName(path), path, uses: [] };
    files.set(path, sprite);
  }
  return sprite;
}

function createStandardUse(draw: DrawCall, compositeOrder: number): SpriteUse {
  const sourceSize = draw.sourceSize;
  return {
    kind: "standard",
    itemId: draw.itemId,
    name: draw.name,
    variant: draw.variant,
    layerNum: draw.layerNum,
    zPos: draw.zPos,
    animation: draw.animation,
    yPos: draw.yPos,
    needsRecolor: draw.needsRecolor,
    recolors: draw.recolors,
    ...(sourceSize
      ? {
          sourceRect: {
            x: 0,
            y: 0,
            width: sourceSize.width,
            height: sourceSize.height,
          },
          destinationRect: {
            x: 0,
            y: draw.yPos,
            width: sourceSize.width,
            height: sourceSize.height,
          },
          ...(sourceSize.width % FRAME_SIZE === 0 &&
          sourceSize.height % FRAME_SIZE === 0
            ? {
                frameGrid: {
                  columns: sourceSize.width / FRAME_SIZE,
                  rows: sourceSize.height / FRAME_SIZE,
                  frameSize: FRAME_SIZE,
                },
              }
            : {}),
        }
      : {}),
    compositeOrder,
  };
}

function createCustomAreaUse(
  area: string,
  item: CustomAreaItem,
  compositeOrder: number,
): SpriteUse {
  return {
    kind: "custom-animation-area",
    itemId: item.itemId,
    name: item.name,
    variant: item.variant,
    layerNum: item.layerNum,
    zPos: item.zPos,
    animation: item.animation,
    needsRecolor: item.type === "extracted_frames" ? item.needsRecolor : false,
    recolors: item.recolors,
    area,
    areaLayerType: item.type,
    compositeOrder,
  };
}

export function createCompositionIndex(
  input: CompositionIndexInput,
): CompositionIndex {
  const files = new Map<string, IndexedSprite>();
  const externalImages: CompositionIndex["externalImages"] = [];

  input.drawCalls.forEach((draw, compositeOrder) => {
    if (draw.source.kind === "custom") {
      externalImages.push({
        kind: "uploaded-image",
        itemId: draw.itemId,
        layerNum: draw.layerNum,
        zPos: draw.zPos,
        animation: draw.animation,
        yPos: draw.yPos,
        destinationRect: {
          x: 0,
          y: draw.yPos,
          width: draw.source.image.naturalWidth,
          height: draw.source.image.naturalHeight,
        },
        embeddedInImage: true,
      });
      return;
    }
    getOrCreateIndexedSprite(files, draw.source.spritePath).uses.push(
      createStandardUse(draw, compositeOrder),
    );
  });

  const customAnimationAreas: CompositionIndex["customAnimationAreas"] = {};
  for (const [area, items] of Object.entries(input.customAreaItems)) {
    const definition = input.customAnimationDefinitions[area];
    if (!definition) {
      throw new Error(`Missing custom animation definition: ${area}`);
    }
    const frameCount = definition.frames[0].length;
    const layers = items.map((item, compositeOrder) => {
      const use = createCustomAreaUse(area, item, compositeOrder);
      getOrCreateIndexedSprite(files, item.spritePath).uses.push(use);
      return use;
    });
    customAnimationAreas[area] = {
      x: 0,
      y: input.customAnimationYPositions[area] ?? 0,
      width: definition.frameSize * frameCount,
      height: definition.frameSize * definition.frames.length,
      frameSize: definition.frameSize,
      frames: definition.frames,
      sourceSingleAnimation: definition.sourceSingleAnimation,
      layers,
    };
  }

  const animationSourceFolders: Record<string, string> = {
    combat: "combat_idle",
    "1h_slash": "backslash",
    "1h_backslash": "backslash",
    "1h_halfslash": "halfslash",
    watering: "thrust",
  };
  const standardAnimations = Object.fromEntries(
    Object.entries(ANIMATION_CONFIGS).map(([name, config]) => [
      name,
      {
        sourceFolder: animationSourceFolders[name] ?? name,
        yOffset: config.row * FRAME_SIZE,
        row: config.row,
        directions: config.num,
        frameCycle: config.cycle,
      },
    ]),
  );

  return {
    format: "universal-lpc-composition-index",
    version: 2,
    image: "character-spritesheet.png",
    bodyType: input.bodyType,
    selections: input.selections,
    sourceRoot: "spritesheets/",
    composition: {
      width: input.width,
      height: input.height,
      coordinateSpace: "pixels-from-top-left",
      frameSize: FRAME_SIZE,
      standardFramesPerRow: STANDARD_ANIMATION_FRAMES_PER_ROW,
      standardAnimations,
      zOrder: "ascending",
    },
    files: Object.fromEntries(
      [...files.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([path, sprite]) => [
          path,
          {
            ...sprite,
            uses: sprite.uses.sort(
              (left, right) =>
                left.zPos - right.zPos ||
                left.compositeOrder - right.compositeOrder,
            ),
          },
        ]),
    ),
    customAnimationAreas,
    externalImages,
  };
}
