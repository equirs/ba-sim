import type { LosMarker } from "../../markers/los-marker";
import type { MarkerPlace, MarkerScope, TileMarkers } from "../../markers/tile-markers";
import type { Point } from "../../render/camera";
import { SEAT_ROLES } from "../../sim/player/scroll-order";
import type { Tile } from "../../sim/tile";
import type { Timeline } from "../../timeline";
import { openColorPopover } from "../settings/color-alpha";
import type { MenuEntry } from "./context-menu";
import type { MenuTarget } from "./menu-options";

const TILE: MenuTarget = { name: "Tile", kind: "tile" };

/** Returns the role and wave in play. */
export function markerScope({ seat, game }: Pick<Timeline, "seat" | "game">): MarkerScope {
  return { role: SEAT_ROLES[seat], wave: game.options.wave };
}

/**
 * Returns RuneLite's ground marker options for the tile: Mark, or a submenu of options for a marked tile. Its color
 * editor opens at the page position.
 */
export function markerEntries(markers: TileMarkers, place: MarkerPlace, editorAt: Point): MenuEntry[] {
  const marker = markers.markerAt(place);
  const toggle = () => markers.toggle(place);
  if (marker === undefined) {
    return [{ action: "Mark", target: TILE, select: toggle }];
  }
  const label = () => {
    const typed = prompt("Label the tile", marker.label ?? "");
    if (typed !== null) {
      markers.setLabel(place, typed.trim());
    }
  };
  const color = () => openColorPopover(marker.color, editorAt, (picked) => markers.setColor(place, picked));
  const submenu: MenuEntry[] = [
    { action: "Unmark", target: null, select: toggle },
    { action: "Label", target: null, select: label },
    { action: "Color", target: null, select: color },
    {
      action: `Per-role: ${marker.roles?.join(", ") ?? "off"}`,
      target: null,
      select: () => markers.togglePerRole(place),
    },
    {
      action: `Per-wave: ${marker.waves?.join(", ") ?? "off"}`,
      target: null,
      select: () => markers.togglePerWave(place),
    },
  ];
  return [{ action: "Marked", target: TILE, select: () => {}, submenu }];
}

/** Returns the option to show the tile's line of sight, or to hide it if already shown. */
export function losEntry(los: LosMarker, region: number, t: Tile): MenuEntry {
  const action = los.isMarked(region, t) ? "Unmark LOS" : "Mark LOS";
  return { action, target: null, select: () => los.toggle(region, t) };
}

/** Returns the Mark Tile and Mark LOS lines for the tile, where their plugins are on, editing at the page point. */
export function markingEntries(
  {
    display,
    markers,
    los,
    timeline,
  }: {
    readonly display: { readonly showGroundMarkers: boolean; readonly showMarkedLos: boolean };
    readonly markers: TileMarkers;
    readonly los: LosMarker;
    readonly timeline: Pick<Timeline, "seat" | "game">;
  },
  t: Tile,
  pagePoint: Point,
): MenuEntry[] {
  const { region } = timeline.game;
  const place = { region, tile: t, ...markerScope(timeline) };
  return [
    ...(display.showGroundMarkers ? markerEntries(markers, place, pagePoint) : []),
    ...(display.showMarkedLos ? [losEntry(los, region, t)] : []),
  ];
}
