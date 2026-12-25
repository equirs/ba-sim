import type { HealerApi, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { deadlineTime, feedUpTo, feedWithOneClick, foodsEaten, type Deadline } from "./healers";
import { lastFreshSpawnClick, leaveForFreshSpawn } from "../penance/spawn-timing";
import { waitOffRunnerPaths } from "../movement/moving";
import { landAtOrAfter } from "./code-feeding";
import { feedFromTile, headForSpawn, meetOnTile, rpFromTile, tagFromTile } from "./tile-feeding";
import { meetSix } from "./one-x-healer";
import { poisonUnfed, poisonUnfedNearby } from "./unfed-healers";
import { walkOffDefender } from "../movement/phasing";
import { standBy } from "./standing-by";
import { calledRps } from "../calls/rp-lures";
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
} from "../penance/reserves";
import type { PoisonTracker } from "../penance/poison";
import { spacedFoodTick } from "../penance/food-spacing";
import { TICK, waveTick } from "../../core/time";
import { distanceTo, isLiving, livingHealer } from "../penance/last-seen";

/**
 * How a team plays the reg code's first two calls, 2 - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1.
 *
 * @category Healer codes
 */
export interface RegCode {
  /** The tile to feed the 6s from at 7.8, e.g. on wave 10. Without it, the player meets the 6s as {@link meetSix} does. */
  readonly nearSpawn?: Tile;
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
  /**
   * A tile to meet the 42s on and wait on until its rp, which also pulls healers off the defender at the trap. The
   * player holds still while pinning the 42s.
   */
  readonly fortyTwoFrom?: Tile;
  /** A tile to tag the 48s from as it comes up, back from the 42s's rp, rather than running to its spawn. */
  readonly fortyEightFrom?: Tile;
  /**
   * A tile on the 48s's way to its lure, for its first food. The player leaves the 42s in time to reach it, e.g. toward
   * the defender by the trap when the 42s wanders off. The player still feeds the 48s as usual.
   */
  readonly fortyEightToward?: Tile;
  /**
   * Whether the 6s's second food waits until its 1(33) food can still kill it between the 36.0 and 48.0 checks, after a
   * first food at 11.4 not before 17.4 (2(21) on wave 10).
   */
  readonly spacedSix?: true;
  /** A tile to walk through on the way to the dispenser, when the player starts south of it. */
  readonly restockVia?: Tile;
  /**
   * The end a healer that a teammate called "rp me" for must die by, which puts it first among the second call's rps.
   * Without it, calls are ignored.
   */
  readonly rpCallsBy?: number;
}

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

// when the 48s's first food is clicked from its meet tile, landing as it comes up
const TAG_AFTER = 1.2;
// the last click that lands the 42s's first food in its window, with a spare tick
const LAST_FORTY_TWO_CLICK = lastFreshSpawnClick(42.0) - TICK;

// plans the reserves' foods so the healer player is back at the spawn for the 42s, or ignoring reach
function reservePlan(h: HealerApi, tracker: PoisonTracker | undefined, reach = true) {
  const ticks = Math.floor((LAST_FORTY_TWO_CLICK - h.time + TICK / 2) / TICK);
  return reach
    ? planReserves(h, RESERVE_GOAL, ticks, { endAt: h.game.healerSpawn, tracker })
    : planReserves(h, RESERVE_GOAL, Infinity, { tracker });
}

// the nearest healer whose death the plan needs, else the 6s
function nextRp(h: HealerApi, tracker: PoisonTracker | undefined): number {
  const planned = [...reservePlan(h, tracker).foods].filter(([, foods]) => foods > 0).map(([id]) => id);
  return planned.sort((a, b) => distanceTo(h, a) - distanceTo(h, b))[0] ?? SIX;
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
    const called = rpCallsBy === undefined ? [] : calledRps(h, waveTick(rpCallsBy)).map(({ id }) => id);
    const planned = [...plan.foods]
      .filter(([, foods]) => foods > 0)
      .map(([id]) => id)
      .sort((a, b) => distanceTo(h, a) - distanceTo(h, b));
    // a teammate's "rp me" comes first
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
    yield* feedUpTo(h, feeding, 1, { deadline });
  }
}

// the 24s's code food, unless it would push a reserve's spawn off by keeping the 24s alive
function* feedTwentyFour(h: HealerApi, deadline: Deadline, tracker: PoisonTracker | undefined): ScriptSteps {
  const foods = 2 - foodsEaten(h, TWENTY_FOUR);
  const fed = new Map([[TWENTY_FOUR, foods]]);
  const unfed = foodsEaten(h, TWENTY_FOUR) === 0;
  if (
    unfed ||
    (foods > 0 && checksOff(h, RESERVE_GOAL, fed, tracker) <= checksOff(h, RESERVE_GOAL, new Map(), tracker))
  ) {
    yield* feed(h, TWENTY_FOUR, foods, deadline);
  }
}

// Returns when the healer spawned, or will spawn if no healer eats more, from the tracker or health bars.
function spawnTime(h: HealerApi, healerId: number, tracker: PoisonTracker | undefined): number {
  const out = h.game.healersOut;
  if (healerId <= out) {
    return (h.game.healer(healerId)?.spawnedOn ?? -Infinity) * TICK;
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
  { atSpawn, fortyTwoRp, waitForReserveBy, fortyTwoFrom, fortyEightFrom, fortyEightToward }: RegCode,
  tracker: PoisonTracker | undefined,
): ScriptSteps {
  const spawnsInTime = (id: number) => spawnsBeforeRestock(h, id, tracker, waitForReserveBy);
  const call = yield* h.hearCall();
  for (const [i, planned] of RESERVE_FOODS.entries()) {
    const id = FORTY_TWO + i;
    const following = RESERVE_FOODS[i + 1];
    const nextDue = () => following !== undefined && spawnsInTime(id + 1);
    const deadline = () => {
      // the 42s gets at least 1 food before the player leaves it for the 48s
      if (nextDue() && !(i === 0 && foodsEaten(h, id) === 0)) {
        const next = spawnTime(h, id + 1, tracker);
        const meet = fortyEightFrom ?? fortyEightToward;
        return meet === undefined ? leaveForFreshSpawn(h, id + 1, next) : leaveForTile(h, meet, next + TAG_AFTER);
      }
      return i === 0 ? LATE_RESERVE_FOODS_BY : lastFreshSpawnClick(spawnTime(h, id, tracker));
    };
    if (!spawnsInTime(id) || h.me.count(call) === 0) {
      return;
    }
    const meetAt = i === 0 ? fortyTwoFrom : fortyEightFrom;
    if (h.game.healersOut < id) {
      // a reserve that spawns on the way gets chased at once
      yield* walkOffDefender(h, meetAt ?? atSpawn, () => h.game.healersOut >= id);
    }
    yield* waitOffRunnerPaths(h, () => h.game.healersOut >= id || !spawnsInTime(id) || deadlinePassed(h, deadline));
    const foods = () => Math.min(planned - foodsEaten(h, id), h.me.count(call) - (nextDue() ? following! : 0));
    const firstBy = () => lastFreshSpawnClick(spawnTime(h, id, tracker));
    const feedFresh = (count: number) => {
      if (meetAt === undefined) {
        return feedWithOneClick(h, id, count, { deadline });
      }
      const clickAt = () => spawnTime(h, id, tracker) + TAG_AFTER;
      return i === 0
        ? meetOnTile(h, id, count, { at: meetAt, firstBy, deadline })
        : tagFromTile(h, id, { at: meetAt, clickAt, deadline });
    };
    // a 42s with only 1 food to get, e.g. after food went on the 24s for a 48s, gets it on time, not at the rp time
    if (i === 0 && fortyTwoRp !== undefined && foods() > 1) {
      yield* feedFresh(foods() - 1);
      yield* meetAt === undefined ? landAtOrAfter(h, fortyTwoRp, id) : rpFromTile(h, [meetAt, id], fortyTwoRp);
    }
    yield* feedFresh(foods());
  }
}

// the last time the player can click something else and still reach the tile to click a food from at the time
function leaveForTile(h: HealerApi, at: Tile, clickAt: number): number {
  const runTicks = Math.ceil(chebyshev(h.me.position, at) / 2);
  return clickAt - (runTicks + 1) * TICK;
}

// whether the deadline passes within the ticks
function deadlinePassed(h: HealerApi, deadline: Deadline, ticks = 0): boolean {
  return h.time + ticks * TICK >= deadlineTime(deadline) - TICK / 2;
}

// feeds like feedWithOneClick, pacing until the healer spawns
function* feed(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  yield* waitOffRunnerPaths(h, () => h.game.healersOut >= healerId || deadlinePassed(h, deadline));
  yield* feedWithOneClick(h, healerId, foods, { deadline });
}

const TWELVE_RP = 27.0;

/**
 * Feeds the first call, 2 - 5(27) - 1 - 1, from 7.8, with the 6s's spacing if the code asks for it. A tracker updated
 * each tick from the first spawn spaces it better than health bars. Returns the call.
 *
 * @category Healer codes
 */
export function* feedRegFirstCall(h: HealerApi, code: RegCode, tracker?: PoisonTracker): ScriptSteps<PoisonFood> {
  const call = yield* h.hearCall();
  const { nearSpawn, twelveFrom, spawnSide } = code;
  const toTwelve = () => leaveForFreshSpawn(h, TWELVE, 12.0);
  if (nearSpawn === undefined) {
    yield* meetSix(h, toTwelve);
  } else {
    yield* h.waitUntilTime(7.8);
    yield* h.send(h.clicks.walk(nearSpawn));
    yield* feed(h, SIX, 1, toTwelve);
  }
  if (twelveFrom !== undefined) {
    yield* feedFromTile(h, TWELVE, 4, { at: twelveFrom, deadline: () => leaveForFreshSpawn(h, EIGHTEEN, 18.0) });
  }
  yield* feed(h, TWELVE, 4 - foodsEaten(h, TWELVE), () => leaveForFreshSpawn(h, EIGHTEEN, 18.0));
  yield* headForSpawn(h, EIGHTEEN, spawnSide);
  yield* feed(h, EIGHTEEN, 1, lastFreshSpawnClick(18.0));
  // a 6s far off isn't chased, and the code adapts instead
  const sixDeadline = () => (wanderedOff(h, SIX) ? -Infinity : leaveForFreshSpawn(h, TWENTY_FOUR, 24.0));
  if (code.spacedSix) {
    yield* spaceSecondSixFood(h, sixDeadline, tracker);
  }
  yield* feed(h, SIX, 2 - foodsEaten(h, SIX), sixDeadline);
  yield* headForSpawn(h, TWENTY_FOUR, spawnSide);
  yield* feed(h, TWENTY_FOUR, 1, lastFreshSpawnClick(24.0));
  // the food a far 6s skipped goes on the 18s before the 12s's rp, keeping what the 12s and 24s still need
  const owed = (id: number, foods: number) => (isLiving(h, id) ? Math.max(foods - foodsEaten(h, id), 0) : 0);
  const left = () => (h.heard === null ? 0 : h.me.count(h.heard)) - owed(TWELVE, 5) - owed(TWENTY_FOUR, 1);
  const spare = () => Math.min(left(), owed(SIX, 2));
  yield* feed(h, EIGHTEEN, spare(), TWELVE_RP - TICK);
  yield* landAtOrAfter(h, TWELVE_RP, TWELVE);
  yield* feed(h, TWELVE, 5 - foodsEaten(h, TWELVE), 30.0);
  yield* moveRpOffWanderingSix(h);
  return call;
}

// The 6s's 1(33). Waiting to leave it slack (e.g. 2(21) over 2(19.8)) costs more than it saves: the wait lands the second
// food late and delays the 24s.
const SIX_THIRD_FOOD = 33.0;
const SIX_THIRD_SLACK = 0;

// paces the 6s's second food by spacedFoodTick, keeping the leave for the 24s
function* spaceSecondSixFood(h: HealerApi, deadline: Deadline, tracker: PoisonTracker | undefined): ScriptSteps {
  const six = livingHealer(h, SIX);
  if (six === undefined || foodsEaten(h, SIX) !== 1) {
    return;
  }
  const by = Math.floor(deadlineTime(deadline) / TICK);
  const spacing = {
    now: h.game.tick,
    by,
    next: waveTick(SIX_THIRD_FOOD),
    slack: SIX_THIRD_SLACK,
    start: tracker?.estimate(six),
  };
  const landOn = spacedFoodTick(six, FORTY_EIGHT_WINDOW, spacing) * TICK;
  yield* standBy(h, SIX, () => h.time >= landOn - TICK - TICK / 2 || deadlinePassed(h, deadline));
}

// a healer this far from the healer player with no player to follow has wandered off
const WANDERED_RANGE = 10;

function wanderedOff(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  return (
    healer !== undefined &&
    healer.target?.kind !== "player" &&
    chebyshev(healer.position, h.me.position) > WANDERED_RANGE
  );
}

/**
 * A 6s that wanders off may not be back for its rp at 33.0, whose death by 48.0 brings out the 48s. So its food goes on
 * the 18s now instead, or the 24s if only that one can die in the 48s's window.
 */
function* moveRpOffWanderingSix(h: HealerApi): ScriptSteps {
  if (!wanderedOff(h, SIX)) {
    return;
  }
  const foodsFor = (id: number) => {
    const healer = livingHealer(h, id);
    return healer === undefined ? null : foodsToDieIn(healer, FORTY_EIGHT_WINDOW, h.game.tick);
  };
  const target = [EIGHTEEN, TWENTY_FOUR].find((id) => foodsFor(id) !== null);
  if (target !== undefined) {
    h.note("moved the 6s's rp");
    yield* feed(h, target, 1, 30.0);
  }
}

/**
 * What the second call follows: the first call, and a poison tracker if the script keeps one.
 *
 * @category Healer codes
 */
export interface AfterFirstCall {
  readonly firstCall: PoisonFood;
  readonly tracker?: PoisonTracker;
}

/**
 * Feeds the second call, 1(33) - 0 - 1(33) - 1 - 5 - 1, with the 42s's and 48s's first foods in their windows, and
 * returns its food. A tracker updated each tick from the first spawn plans the reserves better than health bars.
 *
 * @category Healer codes
 */
export function* feedRegSecondCall(
  h: HealerApi,
  code: RegCode,
  { firstCall, tracker }: AfterFirstCall,
): ScriptSteps<PoisonFood> {
  yield* standBy(h, TWENTY_FOUR, () => h.heard !== firstCall);
  const secondCall = yield* h.hearCall();
  const leaveForFortyTwo = () => leaveForFreshSpawn(h, FORTY_TWO, 42.0);
  // the 24s's food isn't timed, so it fills the wait for 33.0
  yield* feed(h, TWENTY_FOUR, 1, 33.0 - TICK);
  // a 24s missed in the first call and still far off goes first, since it can't stay unpoisoned
  yield* poisonUnfed(h, TWENTY_FOUR, leaveForFortyTwo);
  yield* landAtOrAfter(h, 33.0, () => nextRp(h, tracker));
  yield* bringOutReserves(h, leaveForFortyTwo, code, tracker);
  yield* feedTwentyFour(h, leaveForFortyTwo, tracker);
  // A reserve that comes after 48.0, e.g. a 48s at 54.0, gets its food in the last call. Waiting for it would make the
  // restock late, and leaves the healer player in sight of the 60s's spawn.
  yield* feedReserves(h, code, tracker);
  yield* poisonUnfedNearby(h, [FORTY_TWO, FORTY_EIGHT]);
  // a heads up for reserves coming later than the code's
  const spawnTick = (id: number) => waveTick(spawnTime(h, id, tracker));
  lateReserveCalls(RESERVE_GOAL, spawnTick).forEach((late) => h.chat(late));
  return secondCall;
}
