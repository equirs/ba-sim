import type { LosMarker } from "../markers/los-marker";
import { opaqueColor, type TileMarkers } from "../markers/tile-markers";
import type { Tile } from "../sim/tile";
import type { MenuEntry } from "./context-menu";

/** Returns RuneLite's ground marker options for the tile: mark or unmark it, and label or color it once marked. */
export function markerEntries(markers: TileMarkers, region: number, t: Tile): MenuEntry[] {
  const marker = markers.markerAt(region, t);
  const toggle = { target: null, select: () => markers.toggle(region, t) };
  if (marker === undefined) {
    return [{ action: "Mark tile", ...toggle }];
  }
  const label = () => {
    const typed = prompt("Label the tile", marker.label ?? "");
    if (typed !== null) {
      markers.setLabel(region, t, typed.trim());
    }
  };
  const color = () => pickColor(opaqueColor(marker.color), (picked) => markers.setColor(region, t, picked));
  return [
    { action: "Unmark tile", ...toggle },
    { action: "Label", target: null, select: label },
    { action: "Color", target: null, select: color },
  ];
}

/** Returns the option to show the tile's line of sight, or to hide it if already shown. */
export function losEntry(los: LosMarker, region: number, t: Tile): MenuEntry {
  const action = los.isMarked(region, t) ? "Unmark LOS" : "Mark LOS";
  return { action, target: null, select: () => los.toggle(region, t) };
}

// opens the browser's color picker, and reports the color picked as an opaque "#AARRGGBB"
function pickColor(current: string, onPicked: (argb: string) => void): void {
  const input = document.createElement("input");
  input.type = "color";
  input.value = current;
  input.className = "color-picker";
  input.addEventListener("change", () => {
    onPicked(`#FF${input.value.slice(1).toUpperCase()}`);
    input.remove();
  });
  input.addEventListener("blur", () => input.remove());
  // the picker opens next to its input, which browsers need in the page
  document.body.append(input);
  input.click();
}
