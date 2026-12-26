import type { CatalogReader, ItemMerged } from "../state/catalog.ts";
import { drawRecolorPreview } from "../canvas/palette-recolor.ts";
import {
  customColorHex,
  customColorKey,
  getBasePalette,
  getPaletteOptions,
  type PaletteOption,
} from "../state/palettes.ts";
import { getSelectionGroup, selectItem, type State } from "../state/state.ts";

export type ItemWithRecolorsModel = {
  readonly name: string;
  readonly isSearchMatch: boolean;
  readonly isCompatible: boolean;
  readonly tooltip?: string;
  readonly isExpanded: boolean;
  readonly isSelected: boolean;
  readonly paletteReady: boolean;
  readonly compactDisplay: boolean;
  readonly paletteOptions: readonly RecolorPaletteOptionModel[];
  readonly selectedColors: Record<string, string>;
  toggle(): void;
  toggleSelection(): void;
  drawPreview(
    canvas: HTMLCanvasElement,
    colors?: Record<string, string>,
    isCancelled?: () => boolean,
  ): Promise<number>;
};

export type RecolorPaletteOptionModel = {
  readonly label?: string;
  readonly color: string;
  readonly hexColor: string;
  prepareSelection(): void;
  selectColor(color: string): void;
};

function applyRememberedColors(
  state: State,
  itemId: string,
  meta: ItemMerged,
  options: readonly PaletteOption[],
  selectedColors: Record<string, string>,
  isCompatible: boolean,
): void {
  if (!isCompatible) return;
  const hasSelectionInGroup = Boolean(
    state.selections[getSelectionGroup(itemId)],
  );

  for (let index = 0; index < options.length; index++) {
    const option = options[index];
    const group =
      index === 0 ? meta.type_name : (option.type_name ?? meta.type_name);
    const mapped = state.rememberedColors[group] ?? selectedColors[group];
    const recolor =
      mapped ??
      (hasSelectionInGroup && index === 0
        ? meta.recolors[0]?.variants?.[0]
        : undefined);
    if (recolor) {
      selectItem(
        state,
        itemId,
        recolor,
        false,
        option.type_name ? index : null,
      );
    }
  }
}

export const itemWithRecolorsModelFactory = {
  create(
    catalog: CatalogReader,
    state: State,
    itemId: string,
    meta: ItemMerged,
    isSearchMatch: boolean,
    isCompatible: boolean,
    tooltip: string,
    showTooltip: boolean,
  ): ItemWithRecolorsModel {
    const nodePath = meta.name === "Body Color" ? "body-body" : itemId;
    const isExpanded = state.expandedNodes[nodePath] || false;
    const group = getSelectionGroup(itemId);
    const isSelected = Object.values(state.selections).some(
      (selectedItem) => selectedItem.itemId === itemId,
    );
    const [paletteOptions, selectedColors] = isExpanded
      ? getPaletteOptions(catalog, state, itemId, meta)
      : [[], {}];
    Object.assign(state.rememberedColors, selectedColors);
    const selectColor = (index: number, recolor: string) => {
      const option = paletteOptions[index];
      const subGroup =
        option.type_name !== meta.type_name ? option.type_name : null;
      state.rememberedColors[subGroup ?? meta.type_name] = recolor;
      selectItem(
        state,
        itemId,
        recolor,
        isSelected && selectedColors[subGroup ?? meta.type_name] === recolor,
        option.type_name ? index : null,
      );
    };
    const optionModels = paletteOptions.map((option, index) => {
      const prepareSelection = () =>
        applyRememberedColors(
          state,
          itemId,
          meta,
          paletteOptions,
          selectedColors,
          isCompatible,
        );
      const baseColors =
        option.colors ??
        getBasePalette(catalog, option.material).unwrapOr(["", "", []])[2];
      const selectedCustomColor = customColorHex(
        option.selectionColor ??
          state.rememberedColors[option.type_name ?? meta.type_name] ??
          "",
      );
      const customColorMatch = selectedCustomColor
        ? /^#([\da-f]{6})/i.exec(selectedCustomColor)
        : null;
      const rememberedColor =
        state.rememberedColors[option.type_name ?? meta.type_name];
      const rememberedPalette =
        rememberedColor && !customColorHex(rememberedColor)
          ? getBasePalette(catalog, option.material, rememberedColor).unwrapOr([
              "",
              "",
              [],
            ])[2]
          : null;
      return {
        label: option.label,
        color:
          (customColorMatch ? `#${customColorMatch[1]}` : undefined) ??
          rememberedPalette?.[Math.floor((rememberedPalette.length - 1) / 2)] ??
          baseColors[Math.floor((baseColors.length - 1) / 2)] ??
          "#808080",
        hexColor:
          selectedCustomColor ??
          rememberedPalette?.[Math.floor((rememberedPalette.length - 1) / 2)] ??
          baseColors[Math.floor((baseColors.length - 1) / 2)] ??
          "#808080",
        prepareSelection,
        selectColor: (color: string) => {
          const recolor = customColorKey(color);
          if (!recolor) return;
          prepareSelection();
          selectColor(index, recolor);
        },
      };
    });

    return {
      name: meta.name,
      isSearchMatch,
      isCompatible,
      tooltip: showTooltip ? tooltip : undefined,
      isExpanded,
      isSelected,
      paletteReady: catalog.isPaletteReady(),
      compactDisplay: state.compactDisplay,
      paletteOptions: optionModels,
      selectedColors,
      toggle: () => {
        state.expandedNodes[nodePath] = !state.expandedNodes[nodePath];
      },
      toggleSelection: () => {
        if (!isCompatible) return;
        if (isSelected) {
          for (const [selectionGroup, selectedItem] of Object.entries(
            state.selections,
          )) {
            if (selectedItem.itemId === itemId) {
              const recolor =
                selectedColors[selectionGroup] ??
                selectedItem.recolor ??
                selectedItem.variant;
              if (recolor) state.rememberedColors[selectionGroup] = recolor;
              delete state.selections[selectionGroup];
            }
          }
          return;
        }

        optionModels[0]?.prepareSelection();
        if (state.selections[group]?.itemId === itemId) return;

        const firstOption = optionModels[0];
        const defaultRecolor =
          state.rememberedColors[group] ??
          meta.recolors[0]?.variants?.[0] ??
          (meta.recolors[0]?.source && firstOption
            ? customColorKey(firstOption.color)
            : null) ??
          meta.recolors[0]?.base ??
          "";
        selectItem(state, itemId, defaultRecolor);
      },
      drawPreview: (canvas, colors = selectedColors, isCancelled) =>
        drawRecolorPreview(
          catalog,
          state,
          itemId,
          meta,
          canvas,
          colors,
          isCancelled,
        ),
    };
  },
};
