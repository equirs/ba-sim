import type { Tile } from "../tile";
import {
  BLOCK_FULL,
  UNLOADED,
  WALL_EAST,
  WALL_NORTH,
  WALL_NORTH_EAST,
  WALL_NORTH_WEST,
  WALL_SOUTH,
  WALL_SOUTH_EAST,
  WALL_SOUTH_WEST,
  WALL_WEST,
} from "./flags";

// flags on the destination tile that block entering it from each direction, indexed by [dx + 1][dy + 1]
const ENTRY_BLOCKERS: readonly (readonly number[])[] = [
  [WALL_NORTH_EAST | WALL_NORTH | WALL_EAST, WALL_EAST, WALL_SOUTH_EAST | WALL_SOUTH | WALL_EAST],
  [WALL_NORTH, 0, WALL_SOUTH],
  [WALL_NORTH_WEST | WALL_NORTH | WALL_WEST, WALL_WEST, WALL_SOUTH_WEST | WALL_SOUTH | WALL_WEST],
];

/** A square grid of collision flags covering one map region. */
export class CollisionMap {
  constructor(
    readonly size: number,
    private readonly flags: readonly number[],
  ) {
    if (flags.length !== size * size) {
      throw new Error(`expected ${size * size} flags, got ${flags.length}`);
    }
  }

  flagsAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) {
      return UNLOADED;
    }
    return this.flags[x + y * this.size] ?? UNLOADED;
  }

  isWalkable(t: Tile): boolean {
    return (this.flagsAt(t.x, t.y) & BLOCK_FULL) === 0;
  }

  /**
   * Returns whether a step of (dx, dy) from the given tile is allowed. Diagonal steps also need both
   * adjacent cardinal steps to be clear.
   */
  canStep(from: Tile, dx: number, dy: number): boolean {
    if (!this.canEnter(from.x + dx, from.y + dy, dx, dy)) {
      return false;
    }
    if (dx === 0 || dy === 0) {
      return true;
    }
    return this.canEnter(from.x + dx, from.y, dx, 0) && this.canEnter(from.x, from.y + dy, 0, dy);
  }

  private canEnter(x: number, y: number, dx: number, dy: number): boolean {
    const blockers = ENTRY_BLOCKERS[dx + 1]?.[dy + 1] ?? 0;
    return (this.flagsAt(x, y) & (BLOCK_FULL | blockers)) === 0;
  }
}
