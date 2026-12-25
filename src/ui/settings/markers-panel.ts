import { importedMarkers, matchingPreset, readBaTiles, toBaTiles, type BaTilesImport } from "../../markers/ba-tiles";
import type { TileMarkers } from "../../markers/tile-markers";
import { askPresetMatches } from "./ba-tiles-dialog";
import { pastedText } from "./clipboard";
import { ColorAlphaInputs } from "./color-alpha";
import { required } from "../dom";

/** Binds new markers' settings, and sharing and clearing tile markers. */
export function bindMarkersPanel(root: HTMLElement, markers: TileMarkers): void {
  bindDefaults(root, markers);
  const status = required(root, "[data-markers=status]");
  const show = (text: string) => {
    status.textContent = text;
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => show("Copied markers to the clipboard."),
      () => show("Couldn't reach the clipboard."),
    );
  };
  required(root, "[data-markers=export]").addEventListener("click", () => copy(markers.export()));
  required(root, "[data-markers=ba-tiles-export]").addEventListener("click", () => copy(toBaTiles(markers.all)));
  required(root, "[data-markers=ba-tiles-import]").addEventListener("click", () => void importBaTiles(markers, show));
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

// adds the BA Tiles on the clipboard, and asks what to do with presets the sim doesn't have
async function importBaTiles(markers: TileMarkers, show: (text: string) => void): Promise<void> {
  const json = await pastedText("Paste BA Tiles (JSON):");
  if (json === null) {
    return;
  }
  let imported: BaTilesImport;
  try {
    imported = readBaTiles(json, markers.defaults.color);
  } catch {
    show("The clipboard doesn't have BA Tiles.");
    return;
  }
  const unmatched = imported.presets.filter((preset) => matchingPreset(preset) === undefined);
  const picked = unmatched.length === 0 ? new Map() : await askPresetMatches(unmatched);
  if (picked === null) {
    show("Canceled the import.");
    return;
  }
  const added = markers.add(importedMarkers(imported, (preset) => matchingPreset(preset) ?? picked.get(preset.id)));
  show(`Added ${added} markers.`);
}

function bindDefaults(root: HTMLElement, markers: TileMarkers): void {
  const color = new ColorAlphaInputs(
    required<HTMLInputElement>(root, "[data-markers=color]"),
    required<HTMLInputElement>(root, "[data-markers=alpha]"),
    (argb) => markers.setDefaults({ color: argb }),
  );
  const perRole = required<HTMLInputElement>(root, "[data-markers=per-role]");
  const perWave = required<HTMLInputElement>(root, "[data-markers=per-wave]");
  const perPreset = required<HTMLInputElement>(root, "[data-markers=per-preset]");
  perRole.addEventListener("change", () => markers.setDefaults({ perRole: perRole.checked }));
  perWave.addEventListener("change", () => markers.setDefaults({ perWave: perWave.checked }));
  perPreset.addEventListener("change", () => markers.setDefaults({ perPreset: perPreset.checked }));
  const show = () => {
    color.argb = markers.defaults.color;
    perRole.checked = markers.defaults.perRole;
    perWave.checked = markers.defaults.perWave;
    perPreset.checked = markers.defaults.perPreset;
  };
  markers.onDefaultsChange(show);
  show();
}
