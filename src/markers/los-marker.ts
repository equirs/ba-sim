import type { CollisionMap } from "../sim/map/collision-map";
import { tilesInNpcSight } from "../sim/map/line-of-sight";
import { sameTile, tile, type Tile } from "../sim/tile";

/** A tile and the walkable tiles an NPC on it can see. */
export interface SightLines {
  readonly origin: Tile;
  readonly visible: readonly Tile[];
  /** In place of the line of sight color from the settings. */
  readonly color?: string;
}

interface MarkedTile {
  readonly regionId: number;
  readonly regionX: number;
  readonly regionY: number;
}

const STORAGE_KEY = "ba-sim.los-marker";

/** One tile per region whose line of sight is shown, kept in local storage. Waves 1-9 and wave 10 are two regions. */
export class LosMarker {
  private readonly marked: Map<number, Tile>;
  private cached: { readonly map: CollisionMap; readonly lines: SightLines } | null = null;

  constructor(private readonly storage: Storage | null) {
    this.marked = new Map(
      parseMarked(read(storage)).map(({ regionId, regionX, regionY }) => [regionId, tile(regionX, regionY)]),
    );
  }

  isMarked(regionId: number, t: Tile): boolean {
    const origin = this.marked.get(regionId);
    return origin !== undefined && sameTile(origin, t);
  }

  /** Marks the tile in place of any other in its region, or unmarks it if already marked. */
  toggle(regionId: number, t: Tile): void {
    if (this.isMarked(regionId, t)) {
      this.marked.delete(regionId);
    } else {
      this.marked.set(regionId, t);
    }
    this.cached = null;
    this.save();
  }

  /** Returns the marked tile's sight lines, or null when no tile in the region is marked. */
  sightLines(map: CollisionMap, regionId: number): SightLines | null {
    const origin = this.marked.get(regionId);
    return origin === undefined ? null : this.sightLinesFrom(map, origin);
  }

  /** Returns the tile's sight lines, whether or not it is marked. */
  sightLinesFrom(map: CollisionMap, origin: Tile): SightLines {
    if (this.cached?.map !== map || !sameTile(this.cached.lines.origin, origin)) {
      this.cached = { map, lines: { origin, visible: tilesInNpcSight(map, origin) } };
    }
    return this.cached.lines;
  }

  private save(): void {
    const marks: MarkedTile[] = [...this.marked].map(([regionId, { x, y }]) => ({ regionId, regionX: x, regionY: y }));
    try {
      if (marks.length === 0) {
        this.storage?.removeItem(STORAGE_KEY);
      } else {
        this.storage?.setItem(STORAGE_KEY, JSON.stringify(marks));
      }
    } catch {
      // storage can be full or blocked; the marker still works for this visit
    }
  }
}

function read(storage: Storage | null): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

// older saves hold a single mark rather than a list
function parseMarked(json: string | null): MarkedTile[] {
  try {
    const value: unknown = JSON.parse(json ?? "[]");
    const marks: unknown[] = Array.isArray(value) ? value : [value];
    return marks.filter(isMarkedTile);
  } catch {
    return [];
  }
}

function isMarkedTile(value: unknown): value is MarkedTile {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const marked = value as Record<string, unknown>;
  return ["regionId", "regionX", "regionY"].every((key) => Number.isInteger(marked[key]));
}
