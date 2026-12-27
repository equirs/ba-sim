import type { DefenderApi, ScriptSteps, Tile } from "../../core/api";
import { tile } from "../../core/tile";

const TILES = [tile(41, 39), tile(44, 41), tile(46, 38), tile(42, 38)];

/** The number of foods in a full Hendi triangle. */
export const TRIANGLE_FOODS = TILES.length;

/**
 * Drops one good food on each tile of the Hendi triangle, starting from (41,39), then heads for `next`. The foods slow
 * the runners into an automatic multikill. With fewer foods, skips the last tiles.
 *
 * @example
 * ```ts
 * yield* hendiTriangle(d, tile(47, 34));
 * ```
 *
 * @category Trap and multikills
 */
export function* hendiTriangle(d: DefenderApi, next: Tile, foods = TRIANGLE_FOODS): ScriptSteps {
  const [first = next, ...rest] = TILES.slice(0, foods);
  yield* d.startWalking(first);
  for (const at of foods === 0 ? [] : [...rest, next]) {
    yield* d.dropOnArrival(1, at);
  }
}
