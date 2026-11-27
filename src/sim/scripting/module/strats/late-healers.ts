import type { HealerApi, HealerView, ScriptSteps } from "../core/api";
import { HEALER_DISPENSER } from "../tiles";
import { feedUpTo } from "./healers";
import { deathTick, poisonEstimate } from "./poison";
import { restockCalledFood } from "./restocking";
import { healersOut } from "./wave-end";

/** Returns the living healer that poison kills last, from health bars. */
export function lastToDie(h: HealerApi): HealerView | undefined {
  const deaths = new Map(
    h.game.healers
      .filter(({ dying }) => !dying)
      .map((healer) => [healer, deathTick(poisonEstimate(healer), h.game.tick)]),
  );
  return [...deaths.keys()].sort((a, b) => deaths.get(b)! - deaths.get(a)!)[0];
}

/**
 * Feeds a food at a time to the healer that poison kills last, until every healer is dead. With none of the call's food
 * left, e.g. in a late wave's next call, the player restocks `full` of it.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { killLateHealers } from "ba-sim/strats";
 *
 * export default healerScript({
 *   id: "late",
 *   name: "Late",
 *   role: "healer",
 *   waves: [7],
 *   *run(h) {
 *     yield* h.waitUntilTime(66.0);
 *     yield* killLateHealers(h, 14);
 *   },
 * });
 * ```
 */
export function* killLateHealers(h: HealerApi, full: number): ScriptSteps {
  while (healersOut(h) < h.game.healersTotal || h.game.healers.some(({ dying }) => !dying)) {
    const call = yield* h.hearCall();
    const target = lastToDie(h);
    const tick = h.game.tick;
    if (h.me.count(call) === 0) {
      yield* h.walkTo(HEALER_DISPENSER);
      yield* restockCalledFood(h, full);
    } else if (target !== undefined) {
      yield* feedUpTo(h, target.id, 1);
    }
    // e.g. a call change ends the feed at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}
