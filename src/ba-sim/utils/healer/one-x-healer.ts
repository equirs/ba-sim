import type { HealerApi, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { HEALER_DISPENSER, SIX_WAIT } from "../../tiles";
import { feedOnceOut, foodsOwed } from "./code-feeding";
import { deadlinePassed, deadlineTime, feedUpTo, guessPoison, type Deadline } from "./healers";
import { lastFreshSpawnClick } from "../penance/spawn-timing";
import { distanceTo } from "../penance/last-seen";
import { keepOffDefender } from "../movement/phasing";
import type { PoisonTracker } from "../penance/poison";
import { checksOff, planReserves, type ReserveGoal } from "../penance/reserves";
import { restockStep, seenOnTheWay } from "./restocking";
import { TICK } from "../../core/time";
import { likelyTarget } from "../penance/target-guesses";

// A 1x healer player's pieces on the late east waves (W8 No X, W9 Standard): the 6s's meet, the guessed second call,
// the reserve spawns and the restock walk.

const SIX = 1;

// the player clicks the 6s when they reach this column, which is on the way to either wait tile
const SIX_CLICK_X = 45;

/**
 * Feeds the 6s its first food. Walks toward the wait tile, (46,36) by default, and clicks the 6s on reaching x = 45
 * along the way. The deadline only counts from there.
 *
 * @category Fresh spawns
 */
export function* meetSix(h: HealerApi, deadline: Deadline, wait: Tile = SIX_WAIT): ScriptSteps {
  if (h.me.destination === null || !sameTile(h.me.destination, wait)) {
    yield* h.startWalking(wait);
  }
  yield* h.waitUntil(() => h.me.position.x >= SIX_CLICK_X);
  yield* feedUpTo(h, SIX, 1, { deadline });
}

/**
 * Feeds the healer that spawns as the second call starts a guess at the new food, instead of waiting for the defender's
 * call. Holds the player's own horn call until then. Returns the food called.
 *
 * @example
 * ```ts
 * const firstCall = yield* h.hearCall();
 * // ... the first call's feeds
 * const call = yield* feedGuessingCall(h, firstCall, { healerId: 5, spawnTime: 30.0 });
 * ```
 *
 * @category Healer codes
 */
export function* feedGuessingCall(
  h: HealerApi,
  firstCall: PoisonFood,
  { healerId, spawnTime }: { readonly healerId: number; readonly spawnTime: number },
): ScriptSteps<PoisonFood> {
  h.holdCalls();
  yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
  const food = guessPoison(h, firstCall);
  yield* feedUpTo(h, healerId, 1, { deadline: lastFreshSpawnClick(spawnTime) + TICK, food });
  h.keepCalling();
  return food();
}

/**
 * Waits for the call to change from `previous`, and returns the new one.
 *
 * @category Guessing calls
 */
export function* waitForNewCall(h: HealerApi, previous: PoisonFood): ScriptSteps<PoisonFood> {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== previous, Infinity);
  return yield* h.hearCall();
}

/**
 * Feeds the healers whose deaths bring out the goal's reserves on time. Plans again each tick, since a healer that
 * wandered off can come back, or another can take the food instead.
 *
 * @category Healer codes
 */
export function* bringOutReserves(
  h: HealerApi,
  goal: ReserveGoal,
  deadline: Deadline,
  tracker: PoisonTracker,
): ScriptSteps {
  let feeding: number | undefined;
  while (!deadlinePassed(h, deadline)) {
    const ticks = Math.floor((deadlineTime(deadline) - h.time) / TICK);
    const plan = planReserves(h, goal, ticks, { tracker });
    const needed = [...plan.foods]
      .filter(([, foods]) => foods > 0)
      .map(([id]) => id)
      .sort((a, b) => distanceTo(h, a) - distanceTo(h, b));
    if (needed.length === 0 || plan.checksOff > (goal.mostOff ?? Infinity)) {
      return;
    }
    // stick with one healer, since switching wastes time walking between them
    feeding = needed.find((id) => id === feeding) ?? needed[0]!;
    yield* feedUpTo(h, feeding, 1, { deadline });
  }
}

/**
 * A healer's foods in the code, and when and how far the player goes to feed them.
 *
 * @category Healer codes
 */
export interface CodeFoods {
  readonly healerId: number;
  /** How many foods the code gives the healer so far this wave. */
  readonly foods: number;
  readonly deadline: Deadline;
  readonly tracker: PoisonTracker;
  /** How far from the player the healer may be. */
  readonly reach: number;
}

/**
 * Feeds the code's foods to the healer within reach, unless they would throw off the goal's reserve spawns.
 *
 * @category Healer codes
 */
export function* feedCodeFoods(
  h: HealerApi,
  goal: ReserveGoal,
  { healerId, foods, deadline, tracker, reach }: CodeFoods,
): ScriptSteps {
  const owed = foodsOwed(h, healerId, foods);
  const off = () => checksOff(h, goal, new Map([[healerId, owed]]), tracker);
  const fits = () => off() <= checksOff(h, goal, new Map(), tracker);
  if (owed > 0 && distanceTo(h, healerId) <= reach && fits()) {
    yield* feedOnceOut(h, healerId, owed, { deadline });
  }
}

/**
 * Walks to the dispenser by the time, avoiding the defender on the trap food. Goes around the cannon's east side if a
 * watched healer with no target would see the player on the way. If it relured onto the player, it would follow them
 * and miss the reds.
 *
 * @category Restock routing
 */
export function* toTheDispenserAround(h: HealerApi, watched: readonly number[], by: number): ScriptSteps {
  let around = false;
  while (chebyshev(h.me.position, HEALER_DISPENSER) > 1 && h.time < by - TICK / 2) {
    around ||= seenOnTheWay(h, (healer) => watched.includes(healer.id) && likelyTarget(h, healer) === null);
    const to = around ? restockStep(h) : HEALER_DISPENSER;
    const walk = keepOffDefender(h, h.clicks.walk(to));
    const heading = walk.type === "walk" ? walk.target : to;
    yield* sameTile(h.me.destination ?? h.me.position, heading) ? h.wait() : h.send(walk);
  }
}
