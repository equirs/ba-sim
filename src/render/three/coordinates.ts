import { Vector3 } from "three";
import type { Tile } from "../../sim/tile";
import type { Point } from "../camera";

// one tile is one world unit, with y up and the game's north (+y) along -z

export function toWorld(point: Point, height = 0): Vector3 {
  return new Vector3(point.x, height, -point.y);
}

export function tileCenter(t: Tile, height = 0): Vector3 {
  return toWorld({ x: t.x + 0.5, y: t.y + 0.5 }, height);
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
