import type { HealerView } from "../../core/api";

// a healer that sprays a runner searches for a player this many ticks later, then every tick
const PLAYER_SEARCH_DELAY = 3;

/**
 * Returns the first tick the healer searches for a player to follow after its last spray. Returns null while it follows
 * something, or if it searches for runners next. It picks a random player from the ones it can see.
 *
 * @example
 * ```ts
 * // a 48s about to relure onto a player
 * const fortyEight = d.game.healer(6);
 * const searchOn = fortyEight === undefined ? null : playerSearchOn(fortyEight);
 * const soon = searchOn !== null && searchOn - d.game.tick <= 2;
 * ```
 *
 * @category Healer targets
 */
export function playerSearchOn({ target, sprayed }: HealerView): number | null {
  return target === null && sprayed?.kind === "runner" ? sprayed.tick + PLAYER_SEARCH_DELAY : null;
}
