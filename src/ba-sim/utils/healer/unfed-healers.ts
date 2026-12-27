import type { HealerApi, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { TICK } from "../../core/time";
import { deadlinePassed, feedUpTo, foodsEaten, type Deadline } from "./healers";
import { hasDied, livingHealer } from "../penance/last-seen";

/**
 * Feeds the healer its first food if it hasn't eaten yet, e.g. a 24s that was out of reach in the first call and would
 * otherwise live through the wave at full health. If it's out of view, the player walks to where they last saw it, and
 * gives up there or at the deadline.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { poisonUnfed } from "ba-sim/utils/healer";
 *
 * export default healerScript({
 *   id: "unfed-24s",
 *   name: "Unfed 24s",
 *   role: "healer",
 *   waves: [10],
 *   *run(h) {
 *     yield* h.waitUntilTime(30.0);
 *     // the 24s, before the 42s's first food
 *     yield* poisonUnfed(h, 4, 41.4);
 *   },
 * });
 * ```
 *
 * @category Feeding
 */
export function* poisonUnfed(h: HealerApi, healerId: number, deadline: Deadline): ScriptSteps {
  while (!deadlinePassed(h, deadline) && foodsEaten(h, healerId) === 0 && !hasDied(h, healerId)) {
    if (livingHealer(h, healerId) !== undefined) {
      const tick = h.game.tick;
      yield* feedUpTo(h, healerId, 1, { deadline });
      if (h.game.tick === tick) {
        yield* h.wait();
      }
      continue;
    }
    const seen = h.game.lastSeenHealer(healerId)?.healer.position;
    if (seen === undefined || sameTile(seen, h.me.position)) {
      return;
    }
    yield* h.startWalking(seen);
  }
}

// an unfed healer this close is worth a short detour, e.g. on the way to restock
const DETOUR_REACH = 8;
const DETOUR_TICKS = 6;

/**
 * Feeds a first food to each healer in view that's within a short detour and hasn't eaten yet, e.g. a 48s lured west to
 * the main past its fresh spawn window. A late first food is still better than none.
 *
 * @category Feeding
 */
export function* poisonUnfedNearby(h: HealerApi, healerIds: readonly number[]): ScriptSteps {
  for (const id of healerIds) {
    const healer = livingHealer(h, id);
    if (healer !== undefined && foodsEaten(h, id) === 0 && chebyshev(healer.position, h.me.position) <= DETOUR_REACH) {
      yield* poisonUnfed(h, id, h.time + DETOUR_TICKS * TICK);
    }
  }
}
