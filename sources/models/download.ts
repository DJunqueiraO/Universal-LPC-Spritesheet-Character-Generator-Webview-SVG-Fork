import { downloadAsPNG, downloadFile } from "../canvas/download.ts";
import {
  canvas as spritesheetCanvas,
  customAreaItems,
  drawCalls,
} from "../canvas/renderer.ts";
import { canvasToBlob } from "../canvas/canvas-utils.ts";
import { getCustomAnimYPositions } from "../canvas/preview-animation.ts";
import { customAnimations } from "../custom-animations.ts";
import type { CatalogReader } from "../state/catalog.ts";
import { createCompositionIndex } from "../state/composition-index.ts";
import {
  exportStateAsJSON,
  importStateFromJSON,
  serializeLayersForJson,
} from "../state/json.ts";
import type { State } from "../state/state.ts";
import { savePersistentPreferences } from "../state/preferences.ts";
import {
  exportIndividualFrames,
  exportSplitAnimations,
  exportSplitItemAnimations,
  exportSplitItemSheets,
} from "../state/zip.ts";
import { zipExportTimestamp } from "../utils/zip-helpers.ts";
import { downloadBlob } from "../utils/download-blob.ts";
import { creditsToCsv, creditsToTxt, getAllCredits } from "../utils/credits.ts";
import { debugLog } from "../utils/debug.ts";

export type ClipboardCommandResult =
  | { readonly kind: "success" }
  | { readonly kind: "failure"; readonly error: unknown }
  | { readonly kind: "unavailable" };

export type DownloadModel = {
  readonly zipDisabled: boolean;
  readonly zipTitle?: string;
  readonly compositionBundleDisabled: boolean;
  readonly compositionBundleTitle?: string;
  readonly zipByAnimationRunning: boolean;
  readonly zipByItemRunning: boolean;
  readonly zipByAnimationAndItemRunning: boolean;
  readonly zipIndividualFramesRunning: boolean;
  saveSpritesheet(): void;
  exportCompositionBundle(): Promise<void>;
  downloadCreditsTxt(): void;
  downloadCreditsCsv(): void;
  exportZipByAnimation(): Promise<void>;
  exportZipByItem(): Promise<void>;
  exportZipByAnimationAndItem(): Promise<void>;
  exportZipByAnimationAndFrame(): Promise<void>;
  exportJsonToClipboard(): Promise<ClipboardCommandResult>;
  importJsonFromClipboard(): Promise<ClipboardCommandResult>;
};

const zipExportTitle = "Wait for layer data to finish loading";

export const downloadModelFactory = {
  create(catalog: CatalogReader, state: State): DownloadModel {
    const zipDisabled = !catalog.isLayersReady();
    const compositionBundleDisabled =
      !catalog.isLayersReady() ||
      state.isRenderingCharacter ||
      !state.previewBootstrapRenderDone;
    return {
      zipDisabled,
      zipTitle: zipDisabled ? zipExportTitle : undefined,
      compositionBundleDisabled,
      compositionBundleTitle: compositionBundleDisabled
        ? !catalog.isLayersReady()
          ? zipExportTitle
          : state.isRenderingCharacter
            ? "Wait for the spritesheet render to finish"
            : "Wait for the initial spritesheet render to finish"
        : undefined,
      zipByAnimationRunning: state.zipByAnimation.isRunning,
      zipByItemRunning: state.zipByItem.isRunning,
      zipByAnimationAndItemRunning: state.zipByAnimationAndItem.isRunning,
      zipIndividualFramesRunning: state.zipIndividualFrames.isRunning,
      saveSpritesheet() {
        if (!window.canvasRenderer) return;
        downloadAsPNG("character-spritesheet.png");
      },
      async exportCompositionBundle() {
        if (
          compositionBundleDisabled ||
          !catalog.isLayersReady() ||
          state.isRenderingCharacter
        ) {
          throw new Error("The spritesheet is not ready to export");
        }
        if (!spritesheetCanvas) {
          throw new Error("The spritesheet canvas is not initialized");
        }
        if (!window.JSZip) {
          throw new Error("JSZip library is not loaded");
        }
        const zip = new window.JSZip();
        const index = createCompositionIndex({
          bodyType: state.bodyType,
          selections: state.selections,
          width: spritesheetCanvas.width,
          height: spritesheetCanvas.height,
          drawCalls,
          customAreaItems,
          customAnimationYPositions: getCustomAnimYPositions(),
          customAnimationDefinitions: customAnimations,
        });
        const zipBlob = canvasToBlob(spritesheetCanvas).then((imageBlob) => {
          zip.file("character-spritesheet.png", imageBlob);
          zip.file("index.json", JSON.stringify(index, null, 2));
          return zip.generateAsync({ type: "blob" });
        });
        await downloadBlob(
          zipBlob,
          `character-spritesheet-${zipExportTimestamp()}-with-index.zip`,
        );
      },
      downloadCreditsTxt() {
        const credits = getAllCredits(
          catalog,
          state.selections,
          state.bodyType,
        );
        downloadFile(creditsToTxt(credits), "credits.txt", "text/plain");
      },
      downloadCreditsCsv() {
        const credits = getAllCredits(
          catalog,
          state.selections,
          state.bodyType,
        );
        downloadFile(creditsToCsv(credits), "credits.csv", "text/csv");
      },
      exportZipByAnimation: () => exportSplitAnimations(catalog, state),
      exportZipByItem: () => exportSplitItemSheets(catalog, state),
      exportZipByAnimationAndItem: () =>
        exportSplitItemAnimations(catalog, state),
      exportZipByAnimationAndFrame: () =>
        exportIndividualFrames(catalog, state),
      async exportJsonToClipboard() {
        if (!window.canvasRenderer) return { kind: "unavailable" };
        try {
          const json = exportStateAsJSON(
            catalog,
            state,
            serializeLayersForJson(drawCalls),
          );
          debugLog(json);
          await navigator.clipboard.writeText(json);
          return { kind: "success" };
        } catch (error) {
          return { kind: "failure", error };
        }
      },
      async importJsonFromClipboard() {
        if (!window.canvasRenderer) return { kind: "unavailable" };
        try {
          const json = await navigator.clipboard.readText();
          debugLog(json);
          Object.assign(state, importStateFromJSON(catalog, state, json));
          savePersistentPreferences(state);
          return { kind: "success" };
        } catch (error) {
          return { kind: "failure", error };
        }
      },
    };
  },
};
