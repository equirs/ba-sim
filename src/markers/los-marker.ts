import type { CollisionMap } from "../sim/map/collision-map";
import { tilesInNpcSight } from "../sim/map/line-of-sight";
import { sameTile, type Tile } from "../sim/tile";

/** A tile and the walkable tiles an NPC on it can see. */
export interface SightLines {
  readonly origin: Tile;
  readonly visible: readonly Tile[];
}

interface MarkedTile {
  readonly regionId: number;
  readonly regionX: number;
  readonly regionY: number;
}

const STORAGE_KEY = "ba-sim.los-marker";

/** The one tile whose line of sight is shown, kept in local storage. */
export class LosMarker {
  private marked: MarkedTile | null;
  private cached: { readonly map: CollisionMap; readonly lines: SightLines } | null = null;

  constructor(private readonly storage: Storage | null) {
    this.marked = parseMarked(read(storage));
  }

  isMarked(regionId: number, t: Tile): boolean {
    const origin = this.originIn(regionId);
    return origin !== null && sameTile(origin, t);
  }

  /** Marks the tile in place of any other, or unmarks it if already marked. */
  toggle(regionId: number, t: Tile): void {
    this.marked = this.isMarked(regionId, t) ? null : { regionId, regionX: t.x, regionY: t.y };
    this.cached = null;
    this.save();
  }

  /** Returns the marked tile's sight lines, or null when no tile in the region is marked. */
  sightLines(map: CollisionMap, regionId: number): SightLines | null {
    const origin = this.originIn(regionId);
    if (origin === null) {
      return null;
    }
    if (this.cached?.map !== map || !sameTile(this.cached.lines.origin, origin)) {
      this.cached = { map, lines: { origin, visible: tilesInNpcSight(map, origin) } };
    }
    return this.cached.lines;
  }

  private originIn(regionId: number): Tile | null {
    const marked = this.marked;
    return marked?.regionId === regionId ? { x: marked.regionX, y: marked.regionY } : null;
  }

  private save(): void {
    try {
      if (this.marked === null) {
        this.storage?.removeItem(STORAGE_KEY);
      } else {
        this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.marked));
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

function parseMarked(json: string | null): MarkedTile | null {
  try {
    const value: unknown = JSON.parse(json ?? "null");
    if (typeof value !== "object" || value === null) {
      return null;
    }
    const marked = value as Record<string, unknown>;
    return ["regionId", "regionX", "regionY"].every((key) => Number.isInteger(marked[key]))
      ? (value as MarkedTile)
      : null;
  } catch {
    return null;
  }
}
