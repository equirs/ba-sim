import type { LosMarker } from "../../markers/los-marker";
import type { MarkerPlace, MarkerScope, TileMarker, TileMarkers } from "../../markers/tile-markers";
import type { Point } from "../../render/camera";
import type { Preset } from "../../sim/scripting/preset";
import type { Role } from "../../sim/game";
import { presetKey, presetOfKey } from "../../strategies/catalog";
import { SEAT_ROLES } from "../../sim/player/scroll-order";
import type { Tile } from "../../sim/tile";
import type { Timeline } from "../../timeline";
import { openColorPopover } from "../settings/color-alpha";
import type { MenuEntry } from "./context-menu";
import { openLimitEditor, type LimitChoices } from "./limit-editor";
import type { MenuTarget } from "./menu-options";

const TILE: MenuTarget = { name: "Tile", kind: "tile" };
const ROLE_CHOICES: LimitChoices<Role> = {
  note: "With none checked, every role sees it.",
  values: ["attacker", "collector", "defender", "healer"],
  nameOf: (role) => role[0]!.toUpperCase() + role.slice(1),
  columns: 2,
};
const WAVE_CHOICES: LimitChoices<number> = {
  note: "With none checked, it shows on every wave.",
  values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  nameOf: String,
  columns: 5,
};

/** Returns the role and wave in play, and the picked preset if it's for that wave. */
export function markerScope({ seat, game }: Pick<Timeline, "seat" | "game">, picked: Preset | null): MarkerScope {
  const { wave } = game.options;
  return { role: SEAT_ROLES[seat], wave, preset: picked?.wave === wave ? presetKey(picked) : null };
}

/**
 * Returns RuneLite's ground marker options for the tile: Mark, or a submenu of options for a marked tile. Its
 * editors open at the page position.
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
    ...limitEntries(markers, marker, editorAt),
    ...(place.preset === null ? [] : [perPresetEntry(markers, place, marker)]),
  ];
  return [{ action: "Marked", target: TILE, select: () => {}, submenu }];
}

// the editors change the marker itself, since the tile no longer shows it once the role or wave in play is unchecked
function limitEntries(markers: TileMarkers, marker: TileMarker, editorAt: Point): MenuEntry[] {
  const { roles, waves, preset } = marker;
  let edited = marker;
  const editRoles = () =>
    openLimitEditor(ROLE_CHOICES, roles, editorAt, (limit) => {
      edited = markers.setLimits(edited, { roles: limit });
    });
  const editWaves = () =>
    openLimitEditor(WAVE_CHOICES, waves, editorAt, (limit) => {
      edited = markers.setLimits(edited, { waves: limit });
    });
  return [
    { action: `Per-role: ${roles?.join(", ") ?? "off"}`, target: null, select: editRoles },
    // a preset is for one wave already
    ...(preset === undefined
      ? [{ action: `Per-wave: ${waves?.join(", ") ?? "off"}`, target: null, select: editWaves }]
      : []),
  ];
}

function perPresetEntry(markers: TileMarkers, place: MarkerPlace, { preset }: TileMarker): MenuEntry {
  const name = preset === undefined ? "off" : (presetOfKey(preset)?.name ?? preset);
  return { action: `Per-preset: ${name}`, target: null, select: () => markers.togglePerPreset(place) };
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
    markerScope: scope,
  }: {
    readonly display: { readonly showGroundMarkers: boolean; readonly showMarkedLos: boolean };
    readonly markers: TileMarkers;
    readonly los: LosMarker;
    readonly timeline: Pick<Timeline, "game">;
    readonly markerScope: () => MarkerScope;
  },
  t: Tile,
  pagePoint: Point,
): MenuEntry[] {
  const { region } = timeline.game;
  const place = { region, tile: t, ...scope() };
  return [
    ...(display.showGroundMarkers ? markerEntries(markers, place, pagePoint) : []),
    ...(display.showMarkedLos ? [losEntry(los, region, t)] : []),
  ];
}
