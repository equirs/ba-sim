import type { HealerApi, PoisonFood, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile } from "../core/tile";
import { HEALER_DISPENSER } from "../tiles";
import { deadlinePassed, deadlineTime, feedOnceOut, foodsOwed } from "./blue-feeding";
import { feedReading, feedUpTo, guessPoison, type Deadline } from "./healers";
import { lastFreshSpawnClick } from "./spawn-timing";
import { foodsEaten } from "./last-seen";
import type { PoisonTracker } from "./poison";
import { checksOff, planReserves, type ReserveGoal } from "./reserves";
import { restockStep, seenOnTheWay } from "./restocking";

// A 1x healer player's pieces on the late east waves (W8 No X, W9 Standard): the 6s's meet, the guessed second call,
// the reserve spawns and the restock walk.

const TICK = 0.6;
const SIX = 1;

/** Where the player meets the 6s: a wait tile, then from a time up the lane to the 12s's tile (user). */
export interface SixMeet {
  readonly wait: Tile;
  readonly upFrom: number;
  readonly upTo: Tile;
  readonly deadline: Deadline;
}

/**
 * Feeds the 6s its first food as it comes into reach. The player waits on the wait tile, then walks up toward the 12s's
 * tile and feeds it on the way (user).
 */
export function* meetSix(h: HealerApi, { wait, upFrom, upTo, deadline }: SixMeet): ScriptSteps {
  yield* h.send(h.clicks.walk(wait));
  // a 6s out of render distance still needs its food
  while (foodsEaten(h, SIX) === 0 && !deadlinePassed(h, deadline)) {
    const six = h.game.healers.find(({ id, dying }) => id === SIX && !dying);
    if (six !== undefined && chebyshev(six.nextPosition, h.me.position) <= 1) {
      yield* feedUpTo(h, SIX, 1, deadline);
      continue;
    }
    const up = h.time >= upFrom - TICK / 2;
    const heading = !up || sameTile(h.me.destination ?? h.me.position, upTo);
    yield* heading ? h.wait() : h.send(h.clicks.walk(upTo));
  }
}

/**
 * Guesses the second call's food on the healer spawning then, rather than waiting for the defender's call, and only
 * then calls the defender (user). Returns the call.
 */
export function* feedGuessingCall(
  h: HealerApi,
  [healerId, spawn]: readonly [number, number],
  firstCall: PoisonFood,
): ScriptSteps<PoisonFood> {
  h.holdCalls();
  yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
  const food = guessPoison(h, firstCall);
  yield* feedReading(h, healerId, 1, { deadline: lastFreshSpawnClick(spawn) + TICK, food });
  h.keepCalling();
  return food();
}

/** Waits for the call to change from the one before, and returns the new one. */
export function* waitForNewCall(h: HealerApi, previous: PoisonFood): ScriptSteps<PoisonFood> {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== previous, Infinity);
  return yield* h.hearCall();
}

/** Returns the chebyshev distance to the living healer, or Infinity. */
export function distanceTo(h: HealerApi, healerId: number): number {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer === undefined ? Infinity : chebyshev(healer.position, h.me.position);
}

/**
 * Feeds the healers whose deaths bring out the goal's reserves on time. Each tick it plans again, so a healer that
 * wanders off can come back, or another takes the food instead.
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
    if (needed.length === 0) {
      return;
    }
    // sticks with one healer, since switching wastes the walks between them
    feeding = needed.find((id) => id === feeding) ?? needed[0]!;
    yield* feedUpTo(h, feeding, 1, deadline);
  }
}

/** When and how far a healer player goes for a code's foods. */
export interface CodeFoods {
  readonly deadline: Deadline;
  readonly tracker: PoisonTracker;
  /** How far from the player the healer may be. */
  readonly reach: number;
}

/** Feeds the code's foods to the healer within reach, unless they would bring the goal's reserves out off time. */
export function* feedCodeFoods(
  h: HealerApi,
  goal: ReserveGoal,
  [healerId, foods]: readonly [number, number],
  { deadline, tracker, reach }: CodeFoods,
): ScriptSteps {
  const owed = foodsOwed(h, healerId, foods);
  const off = () => checksOff(h, goal, new Map([[healerId, owed]]), tracker);
  const fits = () => off() <= checksOff(h, goal, new Map(), tracker);
  if (owed > 0 && distanceTo(h, healerId) <= reach && fits()) {
    yield* feedOnceOut(h, healerId, owed, deadline);
  }
}

/**
 * Walks to the dispenser by the time, around the cannon's east side once a watched healer with no target sees the way,
 * since one that relures onto the player follows it there and misses the reds.
 */
export function* toTheDispenserAround(h: HealerApi, watched: readonly number[], by: number): ScriptSteps {
  let around = false;
  while (chebyshev(h.me.position, HEALER_DISPENSER) > 1 && h.time < by - TICK / 2) {
    around ||= seenOnTheWay(h, ({ id, target }) => watched.includes(id) && target === null);
    const to = around ? restockStep(h) : HEALER_DISPENSER;
    yield* sameTile(h.me.destination ?? h.me.position, to) ? h.wait() : h.send(h.clicks.walk(to));
  }
}
