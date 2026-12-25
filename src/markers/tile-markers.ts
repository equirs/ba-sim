import type { Role } from "../sim/game";
import type { Tile } from "../sim/tile";
import { parseDefaults, parseMarkers } from "./marker-json";

/** A marked tile, in RuneLite ground marker form so markers move between the two. */
export interface TileMarker {
  readonly regionId: number;
  readonly regionX: number;
  readonly regionY: number;
  readonly z: number;
  /** "#AARRGGBB", as RuneLite writes it. */
  readonly color: string;
  readonly label?: string;
  /** The waves that show the marker, or all of them when absent. */
  readonly waves?: readonly number[];
  /** The roles that see the marker, or all of them when absent. */
  readonly roles?: readonly Role[];
  /** The key of the preset that shows the marker, or any preset and none when absent. */
  readonly preset?: string;
}

/** The role, wave and preset in play, which decide the markers shown. */
export interface MarkerScope {
  readonly role: Role;
  readonly wave: number;
  /** The picked preset's key, or null without one. */
  readonly preset: string | null;
}

/** A tile as seen from a role, wave and preset. */
export interface MarkerPlace extends MarkerScope {
  readonly region: number;
  readonly tile: Tile;
}

/** The settings new markers take. */
export interface MarkerDefaults {
  /** The last color picked, in "#AARRGGBB". */
  readonly color: string;
  readonly perRole: boolean;
  readonly perWave: boolean;
  /** Applies only while a preset is picked. */
  readonly perPreset: boolean;
}

// a change's undefined fields are removed from the marker
type MarkerChanges = { [K in "color" | "label" | "waves" | "roles" | "preset"]?: TileMarker[K] | undefined };

const STORAGE_KEY = "ba-sim.tile-markers";
const DEFAULTS_KEY = "ba-sim.tile-marker-defaults";

/**
 * Tile markers kept in local storage, independent of any renderer. A tile can hold markers for different roles,
 * waves and presets. Where more than one applies, the newest shows and takes edits.
 */
export class TileMarkers {
  private markers: TileMarker[];
  private newMarkers: MarkerDefaults;
  private readonly defaultsListeners: (() => void)[] = [];

  constructor(private readonly storage: Storage | null) {
    this.markers = parseMarkers(read(storage, STORAGE_KEY)) ?? [];
    this.newMarkers = parseDefaults(read(storage, DEFAULTS_KEY));
  }

  get defaults(): MarkerDefaults {
    return this.newMarkers;
  }

  /** Returns every marker, for all regions, roles, waves and presets. */
  get all(): readonly TileMarker[] {
    return this.markers;
  }

  setDefaults(changes: Partial<MarkerDefaults>): void {
    this.newMarkers = { ...this.newMarkers, ...changes };
    write(this.storage, DEFAULTS_KEY, JSON.stringify(this.newMarkers));
    this.defaultsListeners.forEach((listener) => listener());
  }

  onDefaultsChange(listener: () => void): void {
    this.defaultsListeners.push(listener);
  }

  /** Returns the markers the scope shows in the region, one per tile. */
  shownIn(regionId: number, scope: MarkerScope): TileMarker[] {
    const byTile = new Map<string, TileMarker>();
    for (const marker of this.markers) {
      if (marker.regionId === regionId && appliesIn(marker, scope)) {
        byTile.set(`${marker.regionX},${marker.regionY}`, marker);
      }
    }
    return [...byTile.values()];
  }

  /** Returns the marker shown on the place's tile, if any. */
  markerAt({ region, tile, ...scope }: MarkerPlace): TileMarker | undefined {
    const shown = this.shownIn(region, scope);
    return shown.find((marker) => marker.regionX === tile.x && marker.regionY === tile.y);
  }

  /** Labels the marker, or removes its label when empty. */
  setLabel(place: MarkerPlace, label: string): void {
    this.update(place, () => ({ label: label === "" ? undefined : label }));
  }

  /** Colors the marker, in RuneLite's "#AARRGGBB", and makes the color the default for new markers. */
  setColor(place: MarkerPlace, color: string): void {
    this.update(place, () => ({ color }));
    this.setDefaults({ color });
  }

  /** Changes the waves or roles that show the marker, where undefined is all of them. Returns the changed marker. */
  setLimits(marker: TileMarker, limits: Pick<MarkerChanges, "waves" | "roles">): TileMarker {
    const limited = revised(marker, limits);
    this.markers = this.markers.map((each) => (each === marker ? limited : each));
    this.save();
    return limited;
  }

  /** Limits the marker to the place's preset, or lifts its preset limit. */
  togglePerPreset(place: MarkerPlace): void {
    this.update(place, (marker) => ({ preset: marker.preset === undefined ? (place.preset ?? undefined) : undefined }));
  }

  toggle(place: MarkerPlace): void {
    const marked = this.markerAt(place);
    if (marked === undefined) {
      this.markers.push(this.newMarker(place));
    } else {
      this.markers = this.markers.filter((marker) => marker !== marked);
    }
    this.save();
  }

  clear(): void {
    this.markers = [];
    this.save();
  }

  /** Returns the markers as JSON that RuneLite's ground markers plugin can import. */
  export(): string {
    return JSON.stringify(this.markers);
  }

  /** Adds markers from RuneLite ground marker JSON, skipping any the list already holds. Returns how many were added. */
  import(json: string): number {
    const incoming = parseMarkers(json);
    if (incoming === null) {
      throw new Error("not a list of RuneLite ground markers");
    }
    return this.add(incoming);
  }

  /** Adds the markers, skipping any the list already holds. Returns how many were added. */
  add(incoming: readonly TileMarker[]): number {
    const added = incoming.filter((marker) => !this.markers.some((held) => isSameMark(held, marker)));
    this.markers.push(...added);
    this.save();
    return added.length;
  }

  private newMarker({ region, tile, role, wave, preset }: MarkerPlace): TileMarker {
    const { color, perRole, perWave, perPreset } = this.newMarkers;
    return {
      regionId: region,
      regionX: tile.x,
      regionY: tile.y,
      z: 0,
      color,
      ...(perWave ? { waves: [wave] } : {}),
      ...(perRole ? { roles: [role] } : {}),
      ...(perPreset && preset !== null ? { preset } : {}),
    };
  }

  private update(place: MarkerPlace, change: (marker: TileMarker) => MarkerChanges): void {
    const target = this.markerAt(place);
    this.markers = this.markers.map((marker) => (marker === target ? revised(marker, change(marker)) : marker));
    this.save();
  }

  private save(): void {
    write(this.storage, STORAGE_KEY, this.export());
  }
}

function appliesIn(marker: TileMarker, { role, wave, preset }: MarkerScope): boolean {
  const inPreset = marker.preset === undefined || marker.preset === preset;
  return inPreset && (marker.roles?.includes(role) ?? true) && (marker.waves?.includes(wave) ?? true);
}

function isSameMark(a: TileMarker, b: TileMarker): boolean {
  return (
    a.regionId === b.regionId &&
    a.regionX === b.regionX &&
    a.regionY === b.regionY &&
    a.z === b.z &&
    a.preset === b.preset &&
    // a preset is for one wave, so it limits the wave too
    (a.preset !== undefined || JSON.stringify(a.waves) === JSON.stringify(b.waves)) &&
    JSON.stringify(a.roles) === JSON.stringify(b.roles)
  );
}

function revised(marker: TileMarker, changes: MarkerChanges): TileMarker {
  const fields = Object.entries({ ...marker, ...changes }).filter(([, value]) => value !== undefined);
  return Object.fromEntries(fields) as unknown as TileMarker;
}

function read(storage: Storage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(storage: Storage | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // storage can be full or blocked; markers still work for this visit
  }
}

/** Returns the markers to draw: yours, with scripts' marks in place of yours on the same tiles while they last. */
export function shownMarkers(yours: readonly TileMarker[], scripts: readonly TileMarker[]): TileMarker[] {
  const covered = (marker: TileMarker) =>
    scripts.some((mark) => mark.regionX === marker.regionX && mark.regionY === marker.regionY);
  return [...yours.filter((marker) => !covered(marker)), ...scripts];
}

/** Returns a marker that draws as a script's mark, whose color is "#rrggbb". */
export function scriptMarker(regionId: number, mark: { tile: Tile; label: string; color: string }): TileMarker {
  const { tile, label, color } = mark;
  const marker = { regionId, regionX: tile.x, regionY: tile.y, z: 0, color: `#FF${color.slice(1).toUpperCase()}` };
  return label === "" ? marker : { ...marker, label };
}
