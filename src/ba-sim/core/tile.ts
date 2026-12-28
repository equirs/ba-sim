import type { Tile } from "./api";

/**
 * @example
 * ```ts
 * const MAINSTACK = tile(36, 42);
 * ```
 *
 * @category Tiles and game terms
 */
export function tile(x: number, y: number): Tile {
  return { x, y };
}

/**
 * @example
 * ```ts
 * if (sameTile(d.me.position, NORTH_OF_TRAP)) {
 *   yield* d.drop(1);
 * }
 * ```
 *
 * @category Comparing tiles
 */
export function sameTile(a: Tile, b: Tile): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Returns the distance between two tiles, where a diagonal step counts as 1.
 *
 * @example
 * ```ts
 * const nearby = d.game.runners.filter((runner) => chebyshev(runner.position, d.me.position) <= 5);
 * ```
 *
 * @category Comparing tiles
 */
export function chebyshev(a: Tile, b: Tile): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * Returns the number of steps between two tiles without diagonals. A tile 1 away is beside the other, where a player
 * feeds a healer.
 *
 * @example
 * ```ts
 * const beside = d.game.healers.filter((healer) => manhattan(healer.position, d.me.position) === 1);
 * ```
 *
 * @category Comparing tiles
 */
export function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

const FULL_TURN = 360;

/**
 * Returns the angle from one tile toward another, in degrees clockwise from north, e.g. 90 for one due east. An npc's
 * `facing` is measured the same way.
 *
 * @example
 * ```ts
 * const east = angleToward(d.me.position, tile(d.me.position.x + 1, d.me.position.y)); // 90
 * ```
 *
 * @category Comparing tiles
 */
export function angleToward(from: Tile, to: Tile): number {
  const degrees = (Math.atan2(to.x - from.x, to.y - from.y) * FULL_TURN) / (2 * Math.PI);
  return (degrees + FULL_TURN) % FULL_TURN;
}
