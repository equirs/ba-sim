import type { Tile } from "../sim/tile";

/** A marked tile, in RuneLite ground marker form so markers move between the two. */
export interface TileMarker {
  readonly regionId: number;
  readonly regionX: number;
  readonly regionY: number;
  readonly z: number;
  /** "#AARRGGBB", as RuneLite writes it. */
  readonly color: string;
  readonly label?: string;
}

/** RuneLite's default ground marker color, opaque yellow. */
export const DEFAULT_MARKER_COLOR = "#FFFFFF00";

const STORAGE_KEY = "ba-sim.tile-markers";

/** Tile markers kept in local storage, independent of any renderer. */
export class TileMarkers {
  private markers: TileMarker[];

  constructor(private readonly storage: Storage | null) {
    this.markers = parseMarkers(read(storage)) ?? [];
  }

  inRegion(regionId: number): readonly TileMarker[] {
    return this.markers.filter((marker) => marker.regionId === regionId);
  }

  isMarked(regionId: number, t: Tile): boolean {
    return this.markerAt(regionId, t) !== undefined;
  }

  markerAt(regionId: number, t: Tile): TileMarker | undefined {
    return this.markers.find((marker) => matches(marker, regionId, t));
  }

  /** Labels a marked tile, or removes its label when empty. */
  setLabel(regionId: number, t: Tile, label: string): void {
    this.update(regionId, t, (marker) => {
      const { regionId: id, regionX, regionY, z, color } = marker;
      return { regionId: id, regionX, regionY, z, color, ...(label === "" ? {} : { label }) };
    });
  }

  /** Colors a marked tile, in RuneLite's "#AARRGGBB". */
  setColor(regionId: number, t: Tile, color: string): void {
    this.update(regionId, t, (marker) => ({ ...marker, color }));
  }

  toggle(regionId: number, t: Tile): void {
    if (this.isMarked(regionId, t)) {
      this.markers = this.markers.filter((marker) => !matches(marker, regionId, t));
    } else {
      this.markers.push({ regionId, regionX: t.x, regionY: t.y, z: 0, color: DEFAULT_MARKER_COLOR });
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

  /** Adds markers from RuneLite ground marker JSON, skipping tiles already marked. Returns how many were added. */
  import(json: string): number {
    const incoming = parseMarkers(json);
    if (incoming === null) {
      throw new Error("not a list of RuneLite ground markers");
    }
    const added = incoming.filter(
      (marker) => !this.isMarked(marker.regionId, { x: marker.regionX, y: marker.regionY }),
    );
    this.markers.push(...added);
    this.save();
    return added.length;
  }

  private update(regionId: number, t: Tile, change: (marker: TileMarker) => TileMarker): void {
    this.markers = this.markers.map((marker) => (matches(marker, regionId, t) ? change(marker) : marker));
    this.save();
  }

  private save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, this.export());
    } catch {
      // storage can be full or blocked; markers still work for this visit
    }
  }
}

function matches(marker: TileMarker, regionId: number, t: Tile): boolean {
  return marker.regionId === regionId && marker.regionX === t.x && marker.regionY === t.y && marker.z === 0;
}

function read(storage: Storage | null): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function parseMarkers(json: string | null): TileMarker[] | null {
  if (json === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) && value.every(isMarker) ? value : null;
  } catch {
    return null;
  }
}

function isMarker(value: unknown): value is TileMarker {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const marker = value as Record<string, unknown>;
  const numbers = ["regionId", "regionX", "regionY", "z"].every((key) => Number.isInteger(marker[key]));
  return (
    numbers && typeof marker.color === "string" && (marker.label === undefined || typeof marker.label === "string")
  );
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

/** Returns a marker's color as "#rrggbb", without its alpha, e.g. for 3D materials. */
export function opaqueColor(argb: string): string {
  const hex = argb.replace("#", "");
  return /^[0-9a-fA-F]{8}$/.test(hex) ? `#${hex.slice(2)}` : "#ffff00";
}

/** Converts RuneLite's "#AARRGGBB" to a CSS color. */
export function cssColor(argb: string): string {
  const hex = argb.replace("#", "");
  if (!/^[0-9a-fA-F]{8}$/.test(hex)) {
    return "#ffff00";
  }
  const [a, r, g, b] = [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${(a ?? 255) / 255})`;
}
