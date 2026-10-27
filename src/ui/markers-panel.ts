import type { TileMarkers } from "../markers/tile-markers";
import { required } from "./dom";

/** Binds copying, pasting and clearing tile markers in RuneLite's ground marker JSON. */
export function bindMarkersPanel(root: HTMLElement, markers: TileMarkers): void {
  const status = required(root, "[data-markers=status]");
  const show = (text: string) => {
    status.textContent = text;
  };

  required(root, "[data-markers=export]").addEventListener("click", () => {
    navigator.clipboard.writeText(markers.export()).then(
      () => show("Copied markers to the clipboard."),
      () => show("Couldn't reach the clipboard."),
    );
  });
  required(root, "[data-markers=import]").addEventListener("click", () => {
    const json = window.prompt("Paste RuneLite ground markers (JSON):");
    if (json === null) {
      return;
    }
    try {
      show(`Added ${markers.import(json)} markers.`);
    } catch {
      show("That isn't RuneLite ground marker JSON.");
    }
  });
  required(root, "[data-markers=clear]").addEventListener("click", () => {
    if (window.confirm("Remove all tile markers?")) {
      markers.clear();
      show("Removed all markers.");
    }
  });
}
