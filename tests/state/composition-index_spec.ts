import { expect } from "chai";
import { describe, it } from "mocha-globals";
import { createCompositionIndex } from "../../sources/state/composition-index.ts";
import type { CompositionIndexInput } from "../../sources/state/composition-index.ts";

describe("composition index", () => {
  it("indexes each used SVG with its animation, layer, Z position, and order", () => {
    const input: CompositionIndexInput = {
      bodyType: "female",
      selections: {
        body: {
          itemId: "body-body",
          name: "Body",
          variant: "light",
          recolor: "body.light",
        },
      },
      width: 832,
      height: 3456,
      drawCalls: [
        {
          itemId: "body-body",
          variant: "light",
          zPos: 10,
          layerNum: 1,
          animation: "walk",
          yPos: 512,
          sourceSize: { width: 576, height: 256 },
          source: {
            kind: "catalog",
            spritePath: "spritesheets/body/light/walk.svg",
          },
        },
        {
          itemId: "shirt-shirt",
          variant: "blue",
          zPos: 20,
          layerNum: 2,
          animation: "walk",
          yPos: 512,
          source: {
            kind: "catalog",
            spritePath: "spritesheets/shirt/blue/walk.svg",
          },
        },
      ],
      customAreaItems: {},
      customAnimationYPositions: {},
      customAnimationDefinitions: {},
    };

    const index = createCompositionIndex(input);

    expect(index.format).to.equal("universal-lpc-composition-index");
    expect(index.version).to.equal(2);
    expect(index.bodyType).to.equal("female");
    expect(Object.keys(index.files)).to.deep.equal([
      "body/light/walk.svg",
      "shirt/blue/walk.svg",
    ]);
    expect(index.files["shirt/blue/walk.svg"].uses[0]).to.deep.equal({
      kind: "standard",
      itemId: "shirt-shirt",
      name: undefined,
      variant: "blue",
      layerNum: 2,
      zPos: 20,
      animation: "walk",
      yPos: 512,
      needsRecolor: undefined,
      recolors: undefined,
      compositeOrder: 1,
    });
    expect(index.files["body/light/walk.svg"].uses[0].sourceRect).to.deep.equal(
      { x: 0, y: 0, width: 576, height: 256 },
    );
    expect(
      index.files["body/light/walk.svg"].uses[0].destinationRect,
    ).to.deep.equal({ x: 0, y: 512, width: 576, height: 256 });
    expect(index.files["body/light/walk.svg"].uses[0].frameGrid).to.deep.equal({
      columns: 9,
      rows: 4,
      frameSize: 64,
    });
    expect(index.composition.coordinateSpace).to.equal("pixels-from-top-left");
    expect(index.composition.standardAnimations.walk.yOffset).to.equal(512);
    expect(
      index.composition.standardAnimations["1h_slash"].sourceFolder,
    ).to.equal("backslash");
    expect(index.composition.standardAnimations["1h_slash"].yOffset).to.equal(
      2944,
    );
    expect(index.composition.zOrder).to.equal("ascending");
  });

  it("includes custom animation layouts, source layers, and uploaded image references", () => {
    const input: CompositionIndexInput = {
      bodyType: "male",
      selections: {},
      width: 832,
      height: 3584,
      drawCalls: [
        {
          itemId: "custom-upload",
          variant: null,
          zPos: 5,
          layerNum: 0,
          animation: "walk",
          yPos: 512,
          source: {
            kind: "custom",
            image: {
              naturalWidth: 832,
              naturalHeight: 3456,
            } as HTMLImageElement,
          },
        },
      ],
      customAreaItems: {
        wheelchair: [
          {
            type: "custom_sprite",
            zPos: 30,
            layerNum: 2,
            spritePath: "spritesheets/wheelchair/back.svg",
            itemId: "wheelchair-wheelchair",
            animation: "wheelchair",
            recolors: null,
            variant: "default",
          },
        ],
      },
      customAnimationYPositions: { wheelchair: 3456 },
      customAnimationDefinitions: {
        wheelchair: {
          frameSize: 64,
          frames: [
            ["sit-n,2", "sit-n,2"],
            ["sit-w,2", "sit-w,2"],
            ["sit-s,2", "sit-s,2"],
            ["sit-e,2", "sit-e,2"],
          ],
        },
      },
    };

    const index = createCompositionIndex(input);

    expect(index.externalImages).to.deep.equal([
      {
        kind: "uploaded-image",
        itemId: "custom-upload",
        layerNum: 0,
        zPos: 5,
        animation: "walk",
        yPos: 512,
        destinationRect: { x: 0, y: 512, width: 832, height: 3456 },
        embeddedInImage: true,
      },
    ]);
    expect(index.customAnimationAreas.wheelchair.y).to.equal(3456);
    expect(index.customAnimationAreas.wheelchair.width).to.equal(128);
    expect(index.customAnimationAreas.wheelchair.height).to.equal(256);
    expect(index.files["wheelchair/back.svg"].uses[0].layerNum).to.equal(2);
    expect(index.files["wheelchair/back.svg"].uses[0].zPos).to.equal(30);
  });

  it("rejects source paths outside the SVG spritesheet tree", () => {
    const input: CompositionIndexInput = {
      bodyType: "male",
      selections: {},
      width: 832,
      height: 3456,
      drawCalls: [
        {
          itemId: "broken",
          variant: null,
          zPos: 0,
          layerNum: 1,
          animation: "walk",
          yPos: 512,
          source: { kind: "catalog", spritePath: "outside/walk.svg" },
        },
      ],
      customAreaItems: {},
      customAnimationYPositions: {},
      customAnimationDefinitions: {},
    };

    let expectedError = false;
    try {
      createCompositionIndex(input);
    } catch (error) {
      expectedError =
        error instanceof Error &&
        /Unexpected sprite source path/.test(error.message);
    }
    expect(expectedError).to.equal(true);
  });

  it("preserves exact SVG viewport geometry when it does not fit a 64px grid", () => {
    const input: CompositionIndexInput = {
      bodyType: "male",
      selections: {},
      width: 832,
      height: 3456,
      drawCalls: [
        {
          itemId: "irregular-sheet",
          variant: null,
          zPos: 10,
          layerNum: 1,
          animation: "walk",
          yPos: 512,
          sourceSize: { width: 384, height: 254 },
          source: {
            kind: "catalog",
            spritePath: "spritesheets/body/irregular.svg",
          },
        },
      ],
      customAreaItems: {},
      customAnimationYPositions: {},
      customAnimationDefinitions: {},
    };

    const use =
      createCompositionIndex(input).files["body/irregular.svg"].uses[0];

    expect(use.sourceRect).to.deep.equal({
      x: 0,
      y: 0,
      width: 384,
      height: 254,
    });
    expect(use.destinationRect).to.deep.equal({
      x: 0,
      y: 512,
      width: 384,
      height: 254,
    });
    expect(use.frameGrid).to.equal(undefined);
  });
});
