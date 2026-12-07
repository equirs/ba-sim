import type { HealerApi, HealerView, ScriptSteps } from "../../core/api";
import { HEALER_DISPENSER } from "../../tiles";
import { feedUpTo, type FeedOptions } from "./healers";
import { deathTick, poisonEstimate, regenOn } from "../penance/poison";
import { destroyAllFood } from "./restocking";
import { sameTile, tile } from "../../core/tile";

// from these in turn the player sees the whole west side, where narnia healers end up (user)
const NARNIA_SEARCH = [tile(28, 29), tile(28, 33)];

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
 * Returns the tick the last healer dies on from health bars, with the foods each is owed landing a tick apart from the
 * next tick, leaving out the healers `skip` passes.
 */
export function lastDeathWithFoods(
  h: HealerApi,
  owed: (healer: HealerView) => number,
  skip: (healer: HealerView) => boolean = () => false,
): number {
  const now = h.game.tick;
  const deaths = h.game.healers
    .filter((healer) => !healer.dying && !skip(healer))
    .map((healer) => {
      const fedOn = Array.from({ length: owed(healer) }, (_, i) => now + 1 + i);
      return deathTick(poisonEstimate(healer), now, (tick) => regenOn(healer, tick), fedOn);
    });
  return Math.max(now, ...deaths);
}

/**
 * Feeds a food at a time to the healer that poison kills last, until every healer is dead, looking for them on the
 * west side while none are in view. With none of the call's food left, e.g. in a late wave's next call, the player
 * destroys their food and stocks up for a mix, since the call is likely to change again before they catch up with the
 * healers (user). A `food` reader, e.g. {@link guessPoison}'s, feeds a guess while the call is unheard.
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
 *     yield* killLateHealers(h);
 *   },
 * });
 * ```
 */
export function* killLateHealers(h: HealerApi, { food }: Pick<FeedOptions, "food"> = {}): ScriptSteps {
  let searched = 0;
  while (h.game.healersKilled < h.game.healersTotal) {
    const call = food === undefined ? yield* h.hearCall() : food();
    const target = lastToDie(h);
    const tick = h.game.tick;
    if (h.me.count(call) === 0) {
      yield* h.walkTo(HEALER_DISPENSER);
      yield* destroyAllFood(h);
      yield* h.stockPoison();
    } else if (target !== undefined) {
      searched = 0;
      yield* feedUpTo(h, target.id, 1, food === undefined ? {} : { food });
    } else if (h.game.healersOut > h.game.healersKilled) {
      searched = yield* searchWest(h, searched);
    }
    // e.g. a call change ends the feed at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// a tick along the narnia search from its nth tile, returning the tile to head for next
function* searchWest(h: HealerApi, nth: number): ScriptSteps<number> {
  const spot = NARNIA_SEARCH[Math.min(nth, NARNIA_SEARCH.length - 1)]!;
  if (sameTile(h.me.position, spot)) {
    return nth + 1;
  }
  if (!sameTile(h.me.destination ?? h.me.position, spot)) {
    yield* h.send(h.clicks.walk(spot));
  }
  return nth;
}
