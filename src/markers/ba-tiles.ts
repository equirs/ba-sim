import type { Role } from "../sim/game";
import type { Preset } from "../sim/scripting/preset";
import { presetKey, presetOfKey, PRESETS } from "../strategies/catalog";
import { isTileMarker } from "./marker-json";
import type { TileMarker } from "./tile-markers";

/** A tile as the BA Tiles RuneLite plugin writes it. */
interface BaTile {
  readonly regionId: number;
  readonly regionX: number;
  readonly regionY: number;
  readonly z: number;
  readonly color?: string | null;
  readonly label?: string | null;
  readonly waves?: readonly number[] | null;
  readonly roles?: readonly string[] | null;
  readonly presetId?: string | null;
}

/** A named set of tiles for one wave and role. */
interface BaTilesPreset {
  readonly id: string;
  readonly name: string;
  readonly wave: number;
  readonly role: string;
}

interface BaTilesExport {
  readonly tiles: readonly BaTile[];
  readonly presets: readonly BaTilesPreset[];
}

/** A preset read from BA Tiles, with its tiles' markers not yet limited to anything. */
export interface ImportedPreset {
  readonly id: string;
  readonly name: string;
  readonly wave: number;
  readonly role: Role;
  readonly markers: readonly TileMarker[];
}

/** What a BA Tiles export holds: markers outside of presets, and the presets with tiles. */
export interface BaTilesImport {
  readonly markers: readonly TileMarker[];
  readonly presets: readonly ImportedPreset[];
}

/** The sim preset an imported preset's tiles show with, every preset of its wave, or none to leave them out. */
export type PresetMatch = Preset | "any" | "skip";

// in the order BA Tiles lists them, since it compares whole lists to skip duplicates
const ROLE_CODES: readonly (readonly [string, Role])[] = [
  ["a", "attacker"],
  ["c", "collector"],
  ["d", "defender"],
  ["h", "healer"],
];
const ALL_ROLES = ROLE_CODES.map(([, role]) => role);
const WAVES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * Returns the markers as JSON that BA Tiles can import. Its presets are for one role, so a marker limited to a sim
 * preset becomes a tile in a preset for each of its roles.
 */
export function toBaTiles(markers: readonly TileMarker[]): string {
  const presets = new Map<string, BaTilesPreset>();
  const tiles = markers.flatMap(({ waves = WAVES, roles, preset: key, ...tile }): BaTile[] => {
    const codes = ROLE_CODES.filter(([, role]) => roles?.includes(role) ?? true).map(([code]) => code);
    if (key === undefined) {
      return [{ ...tile, waves, roles: codes }];
    }
    const preset = presetOfKey(key);
    if (preset === undefined) {
      return [];
    }
    const { name, wave } = preset;
    return codes.map((role) => {
      const id = exportedId(preset, role);
      presets.set(id, { id, name, wave, role });
      return { ...tile, waves: [wave], roles: [role], presetId: id };
    });
  });
  // versions of BA Tiles without presets read only a bare list
  return JSON.stringify(presets.size === 0 ? tiles : { tiles, presets: [...presets.values()] });
}

/**
 * Reads a BA Tiles export, or the backup its "Export all" writes. Tiles without a color take the given one. Throws if
 * the text is neither.
 */
export function readBaTiles(json: string, defaultColor: string): BaTilesImport {
  const { tiles, presets } = readExport(JSON.parse(json));
  const tilesOf = (presetId: string | null) => tiles.filter((tile) => (tile.presetId ?? null) === presetId);
  return {
    markers: tilesOf(null).map((tile) => markerOf(tile, defaultColor)),
    presets: presets
      .map(({ id, name, wave, role }) => ({
        ...{ id, name, wave, role: roleOf(role) },
        // the preset sets the limits
        markers: tilesOf(id).map((tile) => markerOf({ ...tile, waves: null, roles: null }, defaultColor)),
      }))
      .filter(({ markers }) => markers.length > 0),
  };
}

/** Returns the sim preset the imported one came from, or else the one with its wave and name. */
export function matchingPreset({ id, name, wave, role }: ImportedPreset): Preset | undefined {
  const code = ROLE_CODES.find(([, known]) => known === role)![0];
  return (
    PRESETS.find((preset) => exportedId(preset, code) === id) ??
    PRESETS.find((preset) => preset.wave === wave && preset.name.toLowerCase() === name.trim().toLowerCase())
  );
}

/** Returns the import's markers, limited by what each preset matches. Presets without a match are left out. */
export function importedMarkers(
  { markers, presets }: BaTilesImport,
  matchOf: (preset: ImportedPreset) => PresetMatch | undefined,
): TileMarker[] {
  const limited = presets.flatMap((preset) => {
    const match = matchOf(preset) ?? "skip";
    if (match === "skip") {
      return [];
    }
    const limit = match === "any" ? { waves: [preset.wave] } : { preset: presetKey(match) };
    return preset.markers.map((marker) => ({ ...marker, ...limit, roles: [preset.role] }));
  });
  return [...markers, ...mergeRoles(limited)];
}

// joins markers that differ only by role, which an export splits by preset
function mergeRoles(markers: readonly (TileMarker & { readonly roles: readonly Role[] })[]): TileMarker[] {
  const groups = new Map<string, { readonly marker: TileMarker; readonly roles: Set<Role> }>();
  for (const { roles, ...marker } of markers) {
    const key = JSON.stringify(Object.entries(marker).sort(([a], [b]) => a.localeCompare(b)));
    const group = groups.get(key) ?? { marker, roles: new Set<Role>() };
    roles.forEach((role) => group.roles.add(role));
    groups.set(key, group);
  }
  return [...groups.values()].map(({ marker, roles }) => ({
    ...marker,
    ...limits({ roles: ALL_ROLES.filter((role) => roles.has(role)) }),
  }));
}

// the same on every export, so BA Tiles adds to the preset it already has
function exportedId(preset: Preset, roleCode: string): string {
  return `ba-sim-${presetKey(preset)}-${roleCode}`;
}

function markerOf(tile: BaTile, defaultColor: string): TileMarker {
  const { regionId, regionX, regionY, z, color, label, waves, roles } = tile;
  const marker = {
    ...{ regionId, regionX, regionY, z, color: color ?? defaultColor },
    ...(label ? { label } : {}),
    ...limits({ waves, roles: roles?.map(roleOf) }),
  };
  if (!isTileMarker(marker)) {
    throw new Error("not a BA Tile");
  }
  return marker;
}

// a list of every wave or role limits nothing, which markers write as no list
function limits({
  waves,
  roles,
}: {
  readonly waves?: readonly number[] | null | undefined;
  readonly roles?: readonly Role[] | undefined;
}): Pick<TileMarker, "waves" | "roles"> {
  return {
    ...(waves == null || new Set(waves).size === WAVES.length ? {} : { waves }),
    ...(roles === undefined || new Set(roles).size === ALL_ROLES.length ? {} : { roles }),
  };
}

function roleOf(code: string): Role {
  const role = ROLE_CODES.find(([known]) => known === code)?.[1];
  if (role === undefined) {
    throw new Error(`unknown BA Tiles role "${code}"`);
  }
  return role;
}

function readExport(value: unknown): BaTilesExport {
  if (Array.isArray(value)) {
    return { tiles: value as BaTile[], presets: [] };
  }
  if (typeof value !== "object" || value === null) {
    throw new Error("not a BA Tiles export");
  }
  if ("baTilesBackup" in value && "entries" in value) {
    return readBackup(value.entries as Readonly<Record<string, string>>);
  }
  if (!("tiles" in value)) {
    throw new Error("not a BA Tiles export");
  }
  const { tiles, presets } = value as Partial<BaTilesExport>;
  return { tiles: tiles ?? [], presets: presets ?? [] };
}

// a backup holds the plugin's settings by name, each as text: the tiles by region, and the presets
function readBackup(entries: Readonly<Record<string, string>>): BaTilesExport {
  const regions = Object.entries(entries).filter(([key]) => key.startsWith("region_"));
  return {
    tiles: regions.flatMap(([, tiles]) => JSON.parse(tiles) as BaTile[]),
    presets: JSON.parse(entries.presets ?? "[]") as BaTilesPreset[],
  };
}
