import type { Tile } from "./api";

/**
 * @example
 * ```ts
 * const MAINSTACK = tile(36, 42);
 * ```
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
 */
export function sameTile(a: Tile, b: Tile): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Returns the number of king moves between two tiles.
 *
 * @example
 * ```ts
 * const nearby = d.game.runners.filter((runner) => chebyshev(runner.position, d.me.position) <= 5);
 * ```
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
 */
export function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
