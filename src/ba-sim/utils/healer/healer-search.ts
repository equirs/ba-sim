import type { HealerView, PlayerApi } from "../../core/api";
import { nextSearchOn, searchesFor } from "../penance/search-timing";
import { likelyTarget } from "../penance/target-guesses";

/**
 * Returns the first tick the healer searches for a player to follow after its last spray. Returns null while it seems
 * to follow something, or if it searches for runners next. It picks a random player from the ones it can see.
 *
 * @example
 * ```ts
 * // a 48s about to relure onto a player
 * const fortyEight = d.game.healer(6);
 * const searchOn = fortyEight === undefined ? null : playerSearchOn(d, fortyEight);
 * const soon = searchOn !== null && searchOn - d.game.tick <= 2;
 * ```
 *
 * @category Npc targets
 */
export function playerSearchOn(p: PlayerApi, healer: HealerView): number | null {
  const searches = healer.sprayed !== null && searchesFor(healer) === "player" && likelyTarget(p, healer) === null;
  return searches ? nextSearchOn(healer) : null;
}
