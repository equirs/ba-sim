import type { HealerApi, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { deadlineTime, feedUpTo, feedWithOneClick, foodsEaten, type Deadline } from "./healers";
import { lastFreshSpawnClick, leaveForFreshSpawn } from "../penance/spawn-timing";
import { waitOffRunnerPaths, type RunnerGuard } from "../movement/moving";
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
  unseenDeathTicks,
  type DeathWindow,
  type ReserveGoal,
} from "../penance/reserves";
import type { PoisonTracker } from "../penance/poison";
import { spacedFoodTick } from "../penance/food-spacing";
import { TICK, waveTick } from "../../core/time";
import { distanceTo, isLiving, livingHealer } from "../penance/last-seen";
import { luredTo } from "../penance/healer-targets";

/**
 * How a team plays the reg code's first two calls, 2 - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1.
 *
 * @category Healer codes
 */
export interface RegCode {
  /** The tile to feed the 6s from at 7.8, e.g. on wave 10. By default, the player meets it like {@link meetSix}. */
  readonly nearSpawn?: Tile;
  /** A tile to walk to after the 6s's first food, where the player feeds the 12s as it arrives. */
  readonly twelveFrom?: Tile;
  /** A tile closer to the healer spawn to wait on for the 18s's and 24s's first foods. */
  readonly spawnSide?: Tile;
  /**
   * The latest reserve spawn to save food for and wait on before restocking, if later than 48.0, e.g. a 48s at 54.0.
   * This makes the restock late.
   */
  readonly waitForReserveBy?: number;
  /** The tile to wait on for the 42s's and 48s's first foods. */
  readonly atSpawn: Tile;
  /** When the 42s's 5th food lands, at the earliest. */
  readonly fortyTwoRp?: number;
  /**
   * A tile to meet the 42s on and wait at until its rp, which also pulls healers off the defender at the trap. The
   * player stands still while pinning the 42s.
   */
  readonly fortyTwoFrom?: Tile;
  /** A tile to tag the 48s from as it arrives, after the 42s's rp, rather than running to its spawn. */
  readonly fortyEightFrom?: Tile;
  /**
   * A tile on the 48s's way to its lure, for its first food. The player leaves the 42s in time to reach it, e.g. toward
   * the defender by the trap if the 42s wanders off. The player still feeds the 48s as usual.
   */
  readonly fortyEightToward?: Tile;
  /**
   * Whether to delay the 6s's second food until its 1(33) food can still kill it between the 36.0 and 48.0 checks.
   * After a first food at 11.4, that's 17.4 at the earliest (2(21) on wave 10).
   */
  readonly spacedSix?: true;
  /** Which runners not to block while feeding the first call, none by default. */
  readonly guard?: RunnerGuard;
  /** A tile to walk through on the way to the dispenser, if the player starts north of it. */
  readonly restockVia?: Tile;
  /**
   * The end that a healer has to die by after a teammate calls "rp me" for it, which puts it first among the second
   * call's rps. Without this, calls are ignored.
   */
  readonly rpCallsBy?: number;
}

const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR, FORTY_TWO, FORTY_EIGHT, SIXTY] = [1, 2, 3, 4, 5, 6, 7];
const FORTY_TWO_FOODS = 5;
// the latest reserve spawn that the healer player waits for before running to the dispenser
const LEAVE_FOR_RESTOCK = 48.0;
// the latest that a reserve spawning after the 42s's time takes the food left in the second call
const LATE_RESERVE_FOODS_BY = 52.8;
// the second call's foods for the reserves that spawn during it, the 42s and 48s if they're on time
const RESERVE_FOODS = [FORTY_TWO_FOODS, 1];

// a reserve comes out on the first check after a death, one per check, so the 48s needs a death in this window
const FORTY_EIGHT_WINDOW: DeathWindow = { after: 60, by: 80 };
// The 12s's last food in the first call brings out the 42s, and the 6s's and 18s's foods at 33.0 bring out the 48s and
// 60s. Any other of the four healers can stand in for one of them.
const RESERVE_GOAL: ReserveGoal = {
  spawnOn: { [FORTY_TWO]: 70, [FORTY_EIGHT]: 80, [SIXTY]: 100 },
  code: { [SIX]: 1, [TWELVE]: 0, [EIGHTEEN]: 1, [TWENTY_FOUR]: 0 },
};

// how long after its spawn to click the 48s's first food from its meet tile, which lands as it arrives
const TAG_AFTER = 1.2;
// the last click that lands the 42s's first food in its window, with a spare tick
const LAST_FORTY_TWO_CLICK = lastFreshSpawnClick(42.0) - TICK;

// plans the reserves' foods so the healer player gets back to the spawn for the 42s, unless `reach` is false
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
 * Feeds the healers whose deaths bring out the 42s, 48s and 60s on time, which are the 6s and 18s by the code. A healer
 * that wandered off can come back, or another of the four can take more food instead.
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
    // stick with one healer, since switching wastes time walking between them
    feeding = called[0] ?? needed.find((id) => id === feeding) ?? needed[0]!;
    // clicking each tick closes in on a healer that walks off
    yield* feedUpTo(h, feeding, 1, { deadline });
  }
}

// the 24s's code food, unless it would delay a reserve's spawn by keeping the 24s alive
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

// Returns when the healer spawned, or when it will if no healer eats more, based on the tracker or health bars.
function spawnTime(h: HealerApi, healerId: number, tracker: PoisonTracker | undefined): number {
  const out = h.game.healersOut;
  if (healerId <= out) {
    return (h.game.healer(healerId)?.spawnedOn ?? -Infinity) * TICK;
  }
  const estimate = estimates(h, tracker);
  const living = h.game.healers.filter(({ dying }) => !dying);
  const deaths = [
    ...living.map((healer) => deathAfterEstimate(estimate(healer), 0, h.game.tick)),
    ...unseenDeathTicks(h, tracker),
  ];
  const spawns = spawnTicks(h.game, deaths);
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
 * Feeds the reserves that spawn by 48.0, or by the code's later time: 5 foods on the 42s and 1 on the 48s. Keeps food
 * for a second reserve that's due by then. If none is, the first reserve takes up to 5 of the food left. With an rp
 * time, the 42s's 5th food lands at or after it.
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
      // immediately chase a reserve that spawns on the way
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
    // a 42s that only needs 1 food, e.g. after the 24s took food for a 48s, gets it on time instead of at the rp time
    if (i === 0 && fortyTwoRp !== undefined && foods() > 1) {
      yield* feedFresh(foods() - 1);
      yield* meetAt === undefined
        ? landAtOrAfter(h, fortyTwoRp, id)
        : rpFromTile(h, fortyTwoRp, { at: meetAt, healerId: id });
    }
    yield* feedFresh(foods());
  }
}

// the last time the player can click something else and still reach the tile to click a food at `clickAt`
function leaveForTile(h: HealerApi, at: Tile, clickAt: number): number {
  const runTicks = Math.ceil(chebyshev(h.me.position, at) / 2);
  return clickAt - (runTicks + 1) * TICK;
}

// whether the deadline passes within the ticks
function deadlinePassed(h: HealerApi, deadline: Deadline, ticks = 0): boolean {
  return h.time + ticks * TICK >= deadlineTime(deadline) - TICK / 2;
}

// feeds like feedWithOneClick, staying out of runners' way until the healer spawns
function* feed(h: HealerApi, healerId: number, foods: number, plan: Deadline | GuardedFeed): ScriptSteps {
  const { deadline, guard } = typeof plan === "object" ? plan : { deadline: plan, guard: undefined };
  yield* waitOffRunnerPaths(h, () => h.game.healersOut >= healerId || deadlinePassed(h, deadline));
  yield* feedWithOneClick(h, healerId, foods, { deadline, guard });
}

interface GuardedFeed {
  readonly deadline: Deadline;
  readonly guard: RunnerGuard | undefined;
}

const TWELVE_RP = 27.0;

/**
 * Feeds the first call, 2 - 5(27) - 1 - 1, starting at 7.8, and spaces the 6s's foods if the code asks for it. A
 * tracker that's updated each tick from the first spawn spaces them better than health bars. Returns the call.
 *
 * @category Healer codes
 */
export function* feedRegFirstCall(h: HealerApi, code: RegCode, tracker?: PoisonTracker): ScriptSteps<PoisonFood> {
  const call = yield* h.hearCall();
  const { nearSpawn, twelveFrom, spawnSide, guard } = code;
  const feedFirst = (id: number, foods: number, deadline: Deadline) => feed(h, id, foods, { deadline, guard });
  const toTwelve = () => leaveForFreshSpawn(h, TWELVE, 12.0);
  if (nearSpawn === undefined) {
    yield* meetSix(h, toTwelve);
  } else {
    yield* h.waitUntilTime(7.8);
    yield* h.startWalking(nearSpawn);
    yield* feedFirst(SIX, 1, toTwelve);
  }
  if (twelveFrom !== undefined) {
    yield* feedFromTile(h, TWELVE, 4, { at: twelveFrom, deadline: () => leaveForFreshSpawn(h, EIGHTEEN, 18.0) });
  }
  yield* feedFirst(TWELVE, 4 - foodsEaten(h, TWELVE), () => leaveForFreshSpawn(h, EIGHTEEN, 18.0));
  yield* headForSpawn(h, EIGHTEEN, spawnSide);
  yield* feedFirst(EIGHTEEN, 1, lastFreshSpawnClick(18.0));
  // don't chase a 6s that's far away; the code adapts instead
  const sixDeadline = () => (wanderedOff(h, SIX) ? -Infinity : leaveForFreshSpawn(h, TWENTY_FOUR, 24.0));
  if (code.spacedSix) {
    yield* spaceSecondSixFood(h, sixDeadline, tracker);
  }
  yield* feedFirst(SIX, 2 - foodsEaten(h, SIX), sixDeadline);
  yield* headForSpawn(h, TWENTY_FOUR, spawnSide);
  yield* feedFirst(TWENTY_FOUR, 1, lastFreshSpawnClick(24.0));
  // the 18s takes the food that a far 6s skipped before the 12s's rp, keeping what the 12s and 24s still need
  const owed = (id: number, foods: number) => (isLiving(h, id) ? Math.max(foods - foodsEaten(h, id), 0) : 0);
  const left = () => (h.heard === null ? 0 : h.me.count(h.heard)) - owed(TWELVE, 5) - owed(TWENTY_FOUR, 1);
  const spare = () => Math.min(left(), owed(SIX, 2));
  yield* feedFirst(EIGHTEEN, spare(), TWELVE_RP - TICK);
  yield* landAtOrAfter(h, TWELVE_RP, TWELVE);
  yield* feedFirst(TWELVE, 5 - foodsEaten(h, TWELVE), 30.0);
  yield* moveRpOffWanderingSix(h);
  return call;
}

// The 6s's 1(33). Waiting to give it slack, e.g. 2(21) over 2(19.8), costs more than it saves, since the second food
// lands late and delays the 24s.
const SIX_THIRD_FOOD = 33.0;
const SIX_THIRD_SLACK = 0;

// times the 6s's second food with spacedFoodTick, while still leaving in time for the 24s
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
    healer !== undefined && luredTo(h, healer) === null && chebyshev(healer.position, h.me.position) > WANDERED_RANGE
  );
}

/**
 * A 6s that wandered off may not be back for its rp at 33.0, and its death by 48.0 brings out the 48s. So the 18s gets
 * that food now instead, or the 24s if it's the only one that can die in the 48s's window.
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
 * Feeds the second call, 1(33) - 0 - 1(33) - 1 - 5 - 1, landing the first foods of the 42s and 48s in their windows,
 * and returns its food. A tracker that's updated each tick from the first spawn plans the reserves better than health
 * bars.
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
  // the 24s's food isn't timed, so it fills the wait until 33.0
  yield* feed(h, TWENTY_FOUR, 1, 33.0 - TICK);
  // a 24s that was missed in the first call and is still far away goes first, since it can't be left unpoisoned
  yield* poisonUnfed(h, TWENTY_FOUR, leaveForFortyTwo);
  yield* landAtOrAfter(h, 33.0, () => nextRp(h, tracker));
  yield* bringOutReserves(h, leaveForFortyTwo, code, tracker);
  yield* feedTwentyFour(h, leaveForFortyTwo, tracker);
  // A reserve that spawns after 48.0, e.g. a 48s at 54.0, gets its food in the last call. Waiting for it would delay
  // the restock and leave the healer player in sight of the 60s's spawn.
  yield* feedReserves(h, code, tracker);
  yield* poisonUnfedNearby(h, [FORTY_TWO, FORTY_EIGHT]);
  // a heads up for reserves that come later than the code's
  const spawnTick = (id: number) => waveTick(spawnTime(h, id, tracker));
  lateReserveCalls(RESERVE_GOAL, spawnTick).forEach((late) => h.chat(late));
  return secondCall;
}
