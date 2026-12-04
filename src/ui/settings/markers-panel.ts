import type { TileMarkers } from "../../markers/tile-markers";
import { ColorAlphaInputs } from "./color-alpha";
import { required } from "../dom";

/** Binds new markers' settings, and copying, pasting and clearing tile markers in RuneLite's ground marker JSON. */
export function bindMarkersPanel(root: HTMLElement, markers: TileMarkers): void {
  bindDefaults(root, markers);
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

function bindDefaults(root: HTMLElement, markers: TileMarkers): void {
  const color = new ColorAlphaInputs(
    required<HTMLInputElement>(root, "[data-markers=color]"),
    required<HTMLInputElement>(root, "[data-markers=alpha]"),
    (argb) => markers.setDefaults({ color: argb }),
  );
  const perRole = required<HTMLInputElement>(root, "[data-markers=per-role]");
  const perWave = required<HTMLInputElement>(root, "[data-markers=per-wave]");
  perRole.addEventListener("change", () => markers.setDefaults({ perRole: perRole.checked }));
  perWave.addEventListener("change", () => markers.setDefaults({ perWave: perWave.checked }));
  const show = () => {
    color.argb = markers.defaults.color;
    perRole.checked = markers.defaults.perRole;
    perWave.checked = markers.defaults.perWave;
  };
  markers.onDefaultsChange(show);
  show();
}
