import { ROLES, type Role } from "../sim/game";
import { isArgb } from "./marker-color";
import type { MarkerDefaults, TileMarker } from "./tile-markers";

/** RuneLite's default ground marker color, opaque yellow. */
export const DEFAULT_MARKER_COLOR = "#FFFFFF00";

/** Returns the markers in the JSON, or null when it isn't a list of them. */
export function parseMarkers(json: string | null): TileMarker[] | null {
  const value = parseJson(json);
  return Array.isArray(value) && value.every(isTileMarker) ? value : null;
}

/** Returns the saved settings for new markers, with defaults for any that are missing. */
export function parseDefaults(json: string | null): MarkerDefaults {
  const saved = (parseJson(json) ?? {}) as Partial<Record<keyof MarkerDefaults, unknown>>;
  const { color, perRole, perWave, perPreset } = saved;
  return {
    color: typeof color === "string" && isArgb(color) ? color : DEFAULT_MARKER_COLOR,
    perRole: perRole === true,
    perWave: perWave === true,
    perPreset: perPreset === true,
  };
}

/** Returns whether a value read from JSON has the shape of a marker. */
export function isTileMarker(value: unknown): value is TileMarker {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const marker = value as Record<string, unknown>;
  const numbers = ["regionId", "regionX", "regionY", "z"].every((key) => Number.isInteger(marker[key]));
  const texts = ["label", "preset"].every((key) => marker[key] === undefined || typeof marker[key] === "string");
  return (
    numbers &&
    texts &&
    typeof marker.color === "string" &&
    isListOf(marker.waves, Number.isInteger) &&
    isListOf(marker.roles, (role) => ROLES.includes(role as Role))
  );
}

function isListOf(value: unknown, isItem: (item: unknown) => boolean): boolean {
  return value === undefined || (Array.isArray(value) && value.every(isItem));
}

function parseJson(json: string | null): unknown {
  try {
    return json === null ? null : JSON.parse(json);
  } catch {
    return null;
  }
}
