import type { HealerApi, HealerView, PoisonFood, ScriptSteps, SeenHealer, Tile } from "../../core/api";
import { HEALER_DISPENSER } from "../../tiles";
import { feedUpTo, type FeedOptions } from "./healers";
import { deathTick, outlivesPoison, poisonEstimate, regenOn, type PoisonTracker } from "../penance/poison";
import { healersOutOfView } from "../wave-end/wave-end";
import { hearOrGuessPoison, POISON_FOODS } from "../calls/unheard-calls";
import { destroyAllFood } from "./restocking";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { RENDER_DISTANCE } from "../../mechanics";

// from these two tiles in turn, the player can see the whole west side, where narnia healers end up
const NARNIA_SEARCH = [tile(28, 29), tile(28, 33)];
// roughly a run to the dispenser and back to the cannon
const TRIP_TICKS = 25;
const CHANGE_SOON = 15;

/** Returns the living healer that poison kills last, judged by health bars. */
export function lastToDie(h: HealerApi): HealerView | undefined {
  const deaths = new Map(
    h.game.healers
      .filter(({ dying }) => !dying)
      .map((healer) => [healer, deathTick(poisonEstimate(healer), h.game.tick)]),
  );
  return [...deaths.keys()].sort((a, b) => deaths.get(b)! - deaths.get(a)!)[0];
}

/**
 * Returns the tick the last healer dies on, judged by health bars, if the foods each one is owed land a tick apart from
 * the next tick. Leaves out healers that `skip` returns true for.
 *
 * @category Last foods
 */
export function lastDeathTickWithFoods(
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
 * Feeds one food at a time to the healer that poison kills last, until every healer is dead. If none are in view, the
 * player looks where they last saw one that poison hasn't killed, then on the west side. If they're out of the called
 * food, e.g. in a late wave's next call, they destroy the rest and stock up on a mix. The call will likely change again
 * before they catch up with the healers. They skip that trip if it can't help. Given a `food` reader, e.g. from
 * `guessPoison`, feeds a guess until the call is heard.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { killLateHealers } from "ba-sim/utils/healer";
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
 *
 * @category Last foods
 */
export function* killLateHealers(h: HealerApi, { food }: Pick<FeedOptions, "food"> = {}): ScriptSteps {
  let search = newSearch();
  while (h.game.healersKilled < h.game.healersTotal) {
    const call = food === undefined ? yield* hearOrGuessPoison(h) : food();
    const target = lastToDie(h);
    const tick = h.game.tick;
    if (h.me.count(call) === 0 && !worthRestocking(h, call)) {
      yield* h.wait();
    } else if (h.me.count(call) === 0) {
      yield* h.walkTo(HEALER_DISPENSER);
      yield* destroyAllFood(h);
      yield* h.stockPoison();
    } else if (target !== undefined) {
      search = newSearch();
      yield* feedUpTo(h, target.id, 1, food === undefined ? {} : { food });
    } else if (h.game.healersOut > h.game.healersKilled) {
      yield* searchStep(h, search);
    }
    // the feed can end at once, e.g. on a call change
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

/** The poison a healer player counted, and the tick the healers should die by. */
interface Goal {
  readonly tracker: PoisonTracker;
  readonly goalTick: number;
}

/**
 * Returns whether a healer out of view would outlive the goal on its poison, e.g. an rp that wandered off, with none
 * left to spawn. Past the goal, any healer out of view counts.
 */
export function hasWanderer(h: HealerApi, { tracker, goalTick }: Goal): boolean {
  if (!healersOutOfView(h)) {
    return false;
  }
  const outlives = ({ healer, seenOn }: SeenHealer) =>
    outlivesPoison(healer, seenOn, goalTick, tracker.estimate(healer));
  return h.game.tick > goalTick || (h.game.healersToSpawn === 0 && sightings(h).some(outlives));
}

/**
 * Looks for a healer out of view that would outlive the goal, first where it was last seen and then on the west side.
 * Then kills the healers left like {@link killLateHealers}.
 */
export function* killWanderers(h: HealerApi, aim: Goal): ScriptSteps {
  const search = newSearch();
  const found = () => h.game.healers.some((healer) => outlivesPoison(healer, h.game.tick, aim.goalTick));
  while (hasWanderer(h, aim) && !found()) {
    const tick = h.game.tick;
    yield* searchStep(h, search);
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
  yield* killLateHealers(h);
}

/**
 * Returns whether the healers are worth a trip to the dispenser. They aren't if poison kills them before the player
 * gets back, or if the player holds food for a call change that comes sooner, e.g. as the main's stall ends.
 */
function worthRestocking(h: HealerApi, call: PoisonFood): boolean {
  const now = h.game.tick;
  const outlivesTrip = h.game.healers.some((healer) => outlivesPoison(healer, now, now + TRIP_TICKS));
  if (!outlivesTrip && !healersOutOfView(h)) {
    return false;
  }
  const holdsOther = POISON_FOODS.some((food) => food !== call && h.me.count(food) > 0);
  const change = h.game.nextCallChangeTick - now;
  return !(holdsOther && change >= 0 && change <= CHANGE_SOON);
}

interface Search {
  /** Healers that are no longer where they were last seen, by spawn order and the tick they were seen on. */
  readonly lost: Set<string>;
  /** Which tile of the narnia search the player is heading for. */
  nth: number;
}

function newSearch(): Search {
  return { lost: new Set(), nth: 0 };
}

// spends a tick looking for healers out of view, first where the player last saw them, then on the west side
function* searchStep(h: HealerApi, search: Search): ScriptSteps {
  const spot = lastSeenAlive(h, search.lost) ?? NARNIA_SEARCH[Math.min(search.nth, NARNIA_SEARCH.length - 1)]!;
  if (sameTile(h.me.position, spot)) {
    search.nth++;
  } else if (!sameTile(h.me.destination ?? h.me.position, spot)) {
    yield* h.startWalking(spot);
  }
}

// the last sighting of each healer out of view that was alive then
function sightings(h: HealerApi): SeenHealer[] {
  return Array.from({ length: h.game.healersOut }, (_, i) => i + 1)
    .filter((id) => h.game.healer(id) === undefined)
    .map((id) => h.game.lastSeenHealer(id))
    .filter((last) => last !== undefined && !last.healer.dying) as SeenHealer[];
}

// Returns the tile of the most recently seen healer that poison hasn't killed. Marks healers that left their tile as
// lost.
function lastSeenAlive(h: HealerApi, lost: Set<string>): Tile | undefined {
  const key = ({ healer, seenOn }: SeenHealer) => `${healer.id}@${seenOn}`;
  const seen = sightings(h)
    .filter((last) => !lost.has(key(last)) && outlivesPoison(last.healer, last.seenOn, h.game.tick))
    .sort((a, b) => b.seenOn - a.seenOn);
  seen
    .filter(({ healer }) => chebyshev(h.me.position, healer.position) <= RENDER_DISTANCE)
    .forEach((last) => lost.add(key(last)));
  return seen.find((last) => !lost.has(key(last)))?.healer.position;
}
