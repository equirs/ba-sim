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
    return this.markers.some((marker) => matches(marker, regionId, t));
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

/** Converts RuneLite's "#AARRGGBB" to a CSS color. */
/** Returns a marker's color as "#rrggbb", without its alpha, e.g. for 3D materials. */
export function opaqueColor(argb: string): string {
  const hex = argb.replace("#", "");
  return /^[0-9a-fA-F]{8}$/.test(hex) ? `#${hex.slice(2)}` : "#ffff00";
}

export function cssColor(argb: string): string {
  const hex = argb.replace("#", "");
  if (!/^[0-9a-fA-F]{8}$/.test(hex)) {
    return "#ffff00";
  }
  const [a, r, g, b] = [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${(a ?? 255) / 255})`;
}
