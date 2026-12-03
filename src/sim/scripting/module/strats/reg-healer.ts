import type { HealerApi, PoisonFood, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile } from "../core/tile";
import { HEALER_SPAWN } from "../tiles";
import {
  feedUpTo,
  feedWithOneClick,
  foodsEaten,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  type Deadline,
} from "./healers";
import { approach, waitOffRunnerPaths } from "./moving";
import { keepOffDefender, walkOffDefender } from "./phasing";
import { calledRps } from "./rp-lures";
import {
  checksOff,
  deathAfterEstimate,
  estimates,
  foodsToDieIn,
  lateReserveCalls,
  planReserves,
  spawnTicks,
  unseenDeaths,
  type DeathWindow,
  type ReserveGoal,
} from "./reserves";
import type { PoisonTracker } from "./poison";
import { healersOut } from "./wave-end";

/** How a team plays the reg code's first two calls, 2 - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1. */
export interface RegCode {
  /** The tile to feed the 6s and 12s from. */
  readonly nearSpawn: Tile;
  /** A tile to walk to after the 6s's first food, where the player feeds the 12s as it comes up. */
  readonly twelveFrom?: Tile;
  /** A tile closer to the healer spawn to wait on for the 18s's and 24s's first foods. */
  readonly spawnSide?: Tile;
  /**
   * The latest reserve spawn the player saves food for and waits on before restocking, if later than 48.0, e.g. a 48s at
   * 54.0. The restock is late then.
   */
  readonly waitForReserveBy?: number;
  /** The tile to wait on for the 42s's and 48s's first foods. */
  readonly atSpawn: Tile;
  /** The time the 42s's 5th food lands at or after. */
  readonly fortyTwoRp?: number;
  /** A tile to walk through on the way to the dispenser, when the player starts south of it. */
  readonly restockVia?: Tile;
  /**
   * The end a healer that a teammate called "rp me" for must die by, which puts it first among the second call's rps.
   * Without it, calls are ignored.
   */
  readonly rpCallsBy?: number;
}

const TICK = 0.6;

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const FORTY_TWO = 5;
const FORTY_EIGHT = 6;
const SIXTY = 7;
const FORTY_TWO_FOODS = 5;
// the latest reserve spawn the healer player waits for before running to the dispenser
const LEAVE_FOR_RESTOCK = 48.0;
// the latest a reserve that comes after the 42s's time takes the food left in the second call
const LATE_RESERVE_FOODS_BY = 52.8;
// the second call's foods for the reserves that spawn in it, the 42s and 48s when they come on time
const RESERVE_FOODS = [FORTY_TWO_FOODS, 1];

// A reserve comes on the first check after a death, one a check, so the 48s needs a death in this window
const FORTY_EIGHT_WINDOW: DeathWindow = { after: 60, by: 80 };
// The 12s's last first call food brings out the 42s, and the 6s's and 18s's foods at 33.0 the 48s and 60s. Any other
// healer of the four can stand in for one of them.
const RESERVE_GOAL: ReserveGoal = {
  cap: 4,
  spawnOn: { [FORTY_TWO]: 70, [FORTY_EIGHT]: 80, [SIXTY]: 100 },
  code: { [SIX]: 1, [TWELVE]: 0, [EIGHTEEN]: 1, [TWENTY_FOUR]: 0 },
};

// the last click that lands the 42s's first food in its window, with a spare tick
const LAST_FORTY_TWO_CLICK = lastFreshSpawnClick(42.0) - TICK;

// plans the reserves' foods so the healer player is back at the spawn for the 42s, or ignoring reach
function reservePlan(h: HealerApi, tracker: PoisonTracker | undefined, reach = true) {
  const ticks = Math.floor((LAST_FORTY_TWO_CLICK - h.time + TICK / 2) / TICK);
  return reach
    ? planReserves(h, RESERVE_GOAL, ticks, { endAt: HEALER_SPAWN, tracker })
    : planReserves(h, RESERVE_GOAL, Infinity, { tracker });
}

// whether a healer out of reach might come back in time for a better plan
function worthWaiting(h: HealerApi, tracker: PoisonTracker | undefined): boolean {
  const plan = reservePlan(h, tracker);
  const unreached = reservePlan(h, tracker, false);
  return [...plan.foods.values()].every((foods) => foods === 0) && unreached.checksOff < plan.checksOff;
}

/**
 * Feeds the healers whose deaths bring out the 42s, 48s and 60s on time, by the code the 6s and 18s. A healer that
 * wanders off can come back, or another of the four takes more food instead.
 */
function* bringOutReserves(
  h: HealerApi,
  deadline: Deadline,
  { rpCallsBy }: RegCode,
  tracker: PoisonTracker | undefined,
): ScriptSteps {
  let feeding: number | undefined;
  while (!deadlinePassed(h, deadline)) {
    const plan = reservePlan(h, tracker);
    const called = rpCallsBy === undefined ? [] : calledRps(h, Math.round(rpCallsBy / TICK)).map(({ id }) => id);
    const planned = [...plan.foods]
      .filter(([, foods]) => foods > 0)
      .map(([id]) => id)
      .sort((a, b) => distanceTo(h, a) - distanceTo(h, b));
    // a teammate's "rp me" comes first (user)
    const needed = [...called, ...planned];
    if (needed.length === 0) {
      if (!worthWaiting(h, tracker)) {
        return;
      }
      yield* waitOffRunnerPaths(h, () => !worthWaiting(h, tracker) || deadlinePassed(h, deadline));
      continue;
    }
    // sticks with one healer, since switching wastes the walks between them
    feeding = called[0] ?? needed.find((id) => id === feeding) ?? needed[0]!;
    // clicking each tick closes on a healer that walks off
    yield* feedUpTo(h, feeding, 1, deadline);
  }
}

// the 24s's code food, unless it would push a reserve's spawn off by keeping the 24s alive
function* feedTwentyFour(h: HealerApi, deadline: Deadline, tracker: PoisonTracker | undefined): ScriptSteps {
  const foods = 2 - foodsEaten(h, TWENTY_FOUR);
  const fed = new Map([[TWENTY_FOUR, foods]]);
  if (foods > 0 && checksOff(h, RESERVE_GOAL, fed, tracker) <= checksOff(h, RESERVE_GOAL, new Map(), tracker)) {
    yield* feed(h, TWENTY_FOUR, foods, deadline);
  }
}

// Returns when the healer spawned, or will spawn if no healer eats more, from the tracker or health bars.
function spawnTime(h: HealerApi, healerId: number, tracker: PoisonTracker | undefined): number {
  const out = healersOut(h);
  if (healerId <= out) {
    return (h.game.healers.find(({ id }) => id === healerId)?.spawnedOn ?? -Infinity) * TICK;
  }
  const estimate = estimates(h, tracker);
  const living = h.game.healers.filter(({ dying }) => !dying);
  const deaths = [
    ...living.map((healer) => deathAfterEstimate(estimate(healer), 0, h.game.tick)),
    ...unseenDeaths(h, tracker),
  ];
  const spawns = spawnTicks(h.game, deaths, RESERVE_GOAL.cap);
  return (spawns[healerId - out - 1] ?? Infinity) * TICK;
}

function spawnsBeforeRestock(
  h: HealerApi,
  healerId: number,
  tracker: PoisonTracker | undefined,
  latest = LEAVE_FOR_RESTOCK,
): boolean {
  return spawnTime(h, healerId, tracker) <= latest + TICK / 2;
}

/**
 * Feeds the reserves that spawn by 48.0, or the code's later time, by the code 5 foods on the 42s and 1 on the 48s.
 * Food for a second reserve due by then is kept. A first reserve that comes with none due after it takes up to 5 of the
 * food left. With an rp time, the 42s's 5th food lands at or after it.
 */
function* feedReserves(
  h: HealerApi,
  { atSpawn, fortyTwoRp, waitForReserveBy }: RegCode,
  tracker: PoisonTracker | undefined,
): ScriptSteps {
  const spawnsInTime = (id: number) => spawnsBeforeRestock(h, id, tracker, waitForReserveBy);
  const call = yield* h.hearCall();
  for (const [i, planned] of RESERVE_FOODS.entries()) {
    const id = FORTY_TWO + i;
    const following = RESERVE_FOODS[i + 1];
    const nextDue = () => following !== undefined && spawnsInTime(id + 1);
    const deadline = () => {
      if (nextDue()) {
        return leaveForFreshSpawn(h, id + 1, spawnTime(h, id + 1, tracker));
      }
      return i === 0 ? LATE_RESERVE_FOODS_BY : lastFreshSpawnClick(spawnTime(h, id, tracker));
    };
    if (!spawnsInTime(id) || h.me.count(call) === 0) {
      return;
    }
    if (healersOut(h) < id) {
      // a reserve that spawns on the way gets chased at once
      yield* walkOffDefender(h, atSpawn, () => healersOut(h) >= id);
    }
    yield* waitOffRunnerPaths(h, () => healersOut(h) >= id || !spawnsInTime(id) || deadlinePassed(h, deadline));
    const foods = () => Math.min(planned - foodsEaten(h, id), h.me.count(call) - (nextDue() ? following! : 0));
    // a 42s with only 1 food to get, e.g. after food went on the 24s for a 48s, gets it on time, not at the rp time (user)
    if (i === 0 && fortyTwoRp !== undefined && foods() > 1) {
      yield* feedWithOneClick(h, id, foods() - 1, deadline);
      yield* landAtOrAfter(h, fortyTwoRp);
    }
    yield* feedWithOneClick(h, id, foods(), deadline);
  }
}

function deadlineTime(deadline: Deadline): number {
  return typeof deadline === "number" ? deadline : deadline();
}

function distanceTo(h: HealerApi, healerId: number): number {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer === undefined ? Infinity : chebyshev(healer.position, h.me.position);
}

// whether the deadline passes within the ticks
function deadlinePassed(h: HealerApi, deadline: Deadline, ticks = 0): boolean {
  return h.time + ticks * TICK >= deadlineTime(deadline) - TICK / 2;
}

// feeds like feedWithOneClick, pacing until the healer spawns
function* feed(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  yield* waitOffRunnerPaths(h, () => healersOut(h) >= healerId || deadlinePassed(h, deadline));
  yield* feedWithOneClick(h, healerId, foods, deadline);
}

// paces so the next food lands at or after the time, as a code's (t) asks
function* landAtOrAfter(h: HealerApi, seconds: number): ScriptSteps {
  yield* waitOffRunnerPaths(h, () => h.time >= seconds - TICK - TICK / 2);
}

/**
 * Waits on the tile for the healer to come up rather than moving in (user), then feeds it the foods, clicking each tick
 * to follow it when it walks off, e.g. after spraying the player. The first click goes once its next step is beside the
 * player, so the food lands as it arrives.
 */
export function* feedFromTile(
  h: HealerApi,
  healerId: number,
  { foods, at, deadline }: { foods: number; at: Tile; deadline: Deadline },
): ScriptSteps {
  const dead = () => healersOut(h) >= healerId && !isLiving(h, healerId);
  while (!comesBeside(h, healerId) && !dead() && !deadlinePassed(h, deadline)) {
    yield* sameTile(h.me.position, at) ? h.wait() : h.send(keepOffDefender(h, h.clicks.walk(at)));
  }
  if (comesBeside(h, healerId)) {
    yield* feedUpTo(h, healerId, foods, deadline);
  }
}

function comesBeside(h: HealerApi, healerId: number): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  const { x, y } = h.me.position;
  return healer !== undefined && Math.abs(healer.nextPosition.x - x) + Math.abs(healer.nextPosition.y - y) === 1;
}

function isLiving(h: HealerApi, healerId: number): boolean {
  return h.game.healers.some(({ id, dying }) => id === healerId && !dying);
}

// waits on the tile, if given, for a spawn's first food
function* toSpawnSide(h: HealerApi, at: Tile | undefined, healerId: number): ScriptSteps {
  if (at !== undefined && healersOut(h) < healerId) {
    yield* h.send(keepOffDefender(h, h.clicks.walk(at)));
  }
}

const TWELVE_RP = 27.0;

/** Feeds the first call, 2 - 5(27) - 1 - 1, from 7.8. */
export function* feedRegFirstCall(h: HealerApi, { nearSpawn, twelveFrom, spawnSide }: RegCode): ScriptSteps {
  yield* h.waitUntilTime(7.8);
  yield* h.send(h.clicks.walk(nearSpawn));
  yield* feed(h, SIX, 1, () => leaveForFreshSpawn(h, TWELVE, 12.0));
  if (twelveFrom !== undefined) {
    yield* feedFromTile(h, TWELVE, { foods: 4, at: twelveFrom, deadline: () => leaveForFreshSpawn(h, EIGHTEEN, 18.0) });
  }
  yield* feed(h, TWELVE, 4 - foodsEaten(h, TWELVE), () => leaveForFreshSpawn(h, EIGHTEEN, 18.0));
  yield* toSpawnSide(h, spawnSide, EIGHTEEN);
  yield* feed(h, EIGHTEEN, 1, lastFreshSpawnClick(18.0));
  // a 6s far off isn't chased, and the code adapts instead (user)
  const sixDeadline = () => (wanderedOff(h, SIX) ? -Infinity : leaveForFreshSpawn(h, TWENTY_FOUR, 24.0));
  yield* feed(h, SIX, 2 - foodsEaten(h, SIX), sixDeadline);
  yield* toSpawnSide(h, spawnSide, TWENTY_FOUR);
  yield* feed(h, TWENTY_FOUR, 1, lastFreshSpawnClick(24.0));
  // the food a far 6s skipped goes on the 18s before the 12s's rp, keeping what the 12s and 24s still need (user)
  const owed = (id: number, foods: number) => (isLiving(h, id) ? Math.max(foods - foodsEaten(h, id), 0) : 0);
  const left = () => (h.heard === null ? 0 : h.me.count(h.heard)) - owed(TWELVE, 5) - owed(TWENTY_FOUR, 1);
  const spare = () => Math.min(left(), owed(SIX, 2));
  yield* feed(h, EIGHTEEN, spare(), TWELVE_RP - TICK);
  yield* landAtOrAfter(h, TWELVE_RP);
  yield* feed(h, TWELVE, 5 - foodsEaten(h, TWELVE), 30.0);
  yield* moveRpOffWanderingSix(h);
}

// a healer this far from the healer player with no player to follow has wandered off
const WANDERED_RANGE = 10;

function wanderedOff(h: HealerApi, healerId: number): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return (
    healer !== undefined &&
    healer.target?.kind !== "player" &&
    chebyshev(healer.position, h.me.position) > WANDERED_RANGE
  );
}

/**
 * A 6s that wanders off may not be back for its rp at 33.0, whose death by 48.0 brings out the 48s. So its food goes on
 * the 18s now instead (user), or the 24s if only that one can die in the 48s's window.
 */
function* moveRpOffWanderingSix(h: HealerApi): ScriptSteps {
  if (!wanderedOff(h, SIX)) {
    return;
  }
  const foodsFor = (id: number) => {
    const healer = h.game.healers.find((candidate) => candidate.id === id && !candidate.dying);
    return healer === undefined ? null : foodsToDieIn(healer, FORTY_EIGHT_WINDOW, h.game.tick);
  };
  const target = [EIGHTEEN, TWENTY_FOUR].find((id) => foodsFor(id) !== null);
  if (target !== undefined) {
    h.note("moved the 6s's rp");
    yield* feed(h, target, 1, 30.0);
  }
}

/**
 * Feeds the second call, 1(33) - 0 - 1(33) - 1 - 5 - 1, with the 42s's and 48s's first foods in their windows, and
 * returns its food. A tracker updated each tick from the first spawn plans the reserves better than health bars.
 */
export function* feedRegSecondCall(h: HealerApi, code: RegCode, tracker?: PoisonTracker): ScriptSteps<PoisonFood> {
  const call = yield* h.hearCall();
  yield* approach(h, TWENTY_FOUR, () => h.heard !== call);
  yield* waitOffRunnerPaths(h, () => h.heard !== call);
  const secondCall = yield* h.hearCall();
  const leaveForFortyTwo = () => leaveForFreshSpawn(h, FORTY_TWO, 42.0);
  // the 24s's food isn't timed, so it fills the wait for 33.0
  yield* feed(h, TWENTY_FOUR, 1, 33.0 - TICK);
  yield* landAtOrAfter(h, 33.0);
  yield* bringOutReserves(h, leaveForFortyTwo, code, tracker);
  yield* feedTwentyFour(h, leaveForFortyTwo, tracker);
  // A reserve that comes after 48.0, e.g. a 48s at 54.0, gets its food in the last call. Waiting for it would make the
  // restock late, and leaves the healer player in sight of the 60s's spawn.
  yield* feedReserves(h, code, tracker);
  // a heads up for reserves coming later than the code's (user)
  const spawnTick = (id: number) => Math.round(spawnTime(h, id, tracker) / TICK);
  lateReserveCalls(RESERVE_GOAL, spawnTick).forEach((late) => h.chat(late));
  return secondCall;
}
