import { Vector3 } from "three";
import { sameTile, type Tile } from "../../sim/tile";
import type { Point } from "../camera";

// one tile is one world unit, with y up and the game's north (+y) along -z

export function toWorld(point: Point, height = 0): Vector3 {
  return new Vector3(point.x, height, -point.y);
}

/** Returns the tile holding a world position on the ground. */
export function tileOf(world: Vector3): Tile {
  return { x: Math.floor(world.x), y: Math.floor(-world.z) };
}

/**
 * Returns the turn about the vertical axis that faces a model along a step of (dx, dy) tiles. Game models face south
 * when unturned.
 */
export function facing(dx: number, dy: number): number {
  return Math.atan2(dx, -dy);
}

/** Remembers the way each unit last stepped, which it keeps facing while standing still. */
export class Facings {
  private readonly turns = new WeakMap<object, number>();

  /** Returns the unit's turn after a step from one tile to another, or its last turn when the step stays put. */
  along(unit: object, from: Tile, to: Tile): number {
    if (!sameTile(from, to)) {
      this.turns.set(unit, facing(to.x - from.x, to.y - from.y));
    }
    return this.turns.get(unit) ?? 0;
  }
}
