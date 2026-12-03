import {
  chebyshev,
  healerScript,
  sameTile,
  tile,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
} from "ba-sim";
import {
  checksOff,
  deadlinePassed,
  deadlineTime,
  deathAfter,
  deathTick,
  eachTick,
  feedFromTile,
  feedOnceOut,
  feedOnSpawn,
  feedWithin,
  feedReading,
  feedUpTo,
  foodsEaten,
  foodsOwed,
  guessPoison,
  healersOut,
  killLateHealers,
  lastFreshSpawnClick,
  landAtOrAfter,
  leaveForFreshSpawn,
  planReserves,
  poisonEstimate,
  poisonTracker,
  restockLastCall,
  restockStep,
  seenOnTheWay,
  settleUntil,
  stopWhen,
  spawnCheckAfter,
  type Deadline,
  type PoisonTracker,
  type ReserveGoal,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const TICK = 0.6;
const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const SIXTY = 7;
// from the user's recording
// where the player waits for the 6s, then walks up x=45 from then to meet one the defender hasn't lured (user)
const SIX_WAIT = tile(46, 36);
const UP_THE_LANE = 9.0;
// the player leaves the 6s then to wait for the 12s
const TO_TWELVE = 11.4;
const TWELVE_FROM = tile(45, 41);
const SPAWN_SIDE = tile(43, 43);
const THIRTY_WAIT = tile(43, 44);
// the 12s's foods, which kill it by 36.0 for the 36s
const TWELVE_FOODS = 9;
// the 12s's foods before the 18s's first, then the rest after it (recording)
const TWELVE_EARLY_FOODS = 6;
// the first call's foods for the 6s, 18s and 24s
const FIRST_CALL_FOODS: readonly (readonly [number, number])[] = [
  [SIX, 1],
  [EIGHTEEN, 1],
  [TWENTY_FOUR, 1],
];
// the second call's foods with the ones before, by the code
const EIGHTEEN_FOODS = 2;
const TWENTY_FOUR_FOODS = 2;
const THIRTY_FOODS = 2;
// the second call's rps land at or after these times (code)
const TWENTY_FOUR_RP = 36.0;
const THIRTY_RP = 48.0;
// where the player waits out the second call's downtime, so healers relure onto it away from the trap (user)
const SETTLE = tile(45, 41);
// the restock: 13 of the two other foods, keeping 3 of the one held most (recording)
const RESTOCK = { full: 13, kept: 3 };
// the cannon's cubby, from where the player feeds the 36s lured beside it and the 60s coming down (recording)
const BY_THE_CUBBY = tile(42, 31);
// the 36s's foods in the last call: excess reds bring its hitpoints down when it's lured east of the cannon (user)
const THIRTY_SIX_LAST_FOODS = { fewest: 1, most: 3 };
// the last call's change
const LAST_CALL = 60.0;
// the end the main's cape stalls for
const GOAL_END = Math.round(75.0 / TICK);
// how far the player goes for a healer owed food
const REACH = 4;
// each earlier healer's foods by the code's end, which one short of them missed an rp
const CODE_FOODS: Readonly<Record<number, number>> = {
  [SIX]: 3,
  [TWELVE]: 9,
  [EIGHTEEN]: 2,
  [TWENTY_FOUR]: 2,
  [THIRTY]: 2,
};
// how far, and how long, the player goes for a stray rp in the last call
const STRAY_REACH = 4;
const STRAY_SECONDS = 3.0;
// how far the player goes for a code food before the 30s's rp, and until when after it for a farther one (user)
const NEAR_REACH = 8;
const FAR_RPS_BY = 52.8;

/**
 * The healer's half of W8 No X, with the code 1 - 9 - 1 - 1 // 2 - 0 - 1 - 1(36) - 2(48) - 1 // 0 - 0 - 0 - 0 - 0 - 1-3
 * - spam. The 12s's 9 foods bring out the 36s at 36.0, and the 6s's 3 the 60s at 60.0. After a 13-13 restock, it feeds
 * the 36s just enough and spams the 60s.
 */
export default healerScript({
  id: "w8-no-x-healer",
  name: "W8 No X healer",
  role: "healer",
  waves: [8],
  codes: [
    {
      text: "W8 1x (36 60)\n1 9 1 1\n2 0 1 1(36) 2(48) 1\n13-13 restock\n0 0 0 0 0 1-3 spam",
      end: 75.0,
    },
  ],
  *run(h) {
    h.keepCalling();
    // counts the healers' hitsplats from the start, as a healer player does
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker));
  },
});

function* play(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  const firstCall = yield* stock(h);
  yield* feedFirstCall(h);
  const secondCall = yield* feedSecondCall(h, firstCall, tracker);
  yield* toTheDispenser(h);
  yield* restockLastCall(h, secondCall, RESTOCK);
  yield* feedLastCall(h, secondCall);
}

// takes the first call once and stocks up, which leaves 12 of it (user's 1x)
function* stock(h: HealerApi): ScriptSteps<PoisonFood> {
  const call = yield* h.hearCall();
  yield* h.waitUntilTime(1.2);
  yield* h.send(h.clicks.takePoison(call));
  yield* h.waitUntilTime(2.4);
  yield* h.send(h.clicks.stockPoison());
  yield* h.waitUntilTime(3.0);
  return call;
}

/** Feeds the first call, 1 - 9 - 1 - 1, each spawn its first food in its window. */
// The feeds walk straight at healers, since bumping runners doesn't matter here, only phasing the defender on the
// trap food, which feedUpTo keeps off (user)
function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* meetSix(h, TO_TWELVE);
  // the 12s comes up to the player here, so the player never goes up to its spawn (user)
  const toEighteen = () => leaveForFreshSpawn(h, EIGHTEEN, 18.0);
  yield* feedFromTile(h, TWELVE, { foods: TWELVE_EARLY_FOODS, at: TWELVE_FROM, deadline: toEighteen });
  yield* h.send(h.clicks.walk(SPAWN_SIDE));
  yield* feedOnSpawn(h, EIGHTEEN, 1, lastFreshSpawnClick(18.0));
  yield* feedOnSpawn(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0));
  yield* feedOnSpawn(h, TWENTY_FOUR, 1, lastFreshSpawnClick(24.0));
  // the 12s's death by 36.0 brings out the 36s, so its foods go in first
  yield* feedOnSpawn(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), 29.4);
  for (const [id, foods] of FIRST_CALL_FOODS) {
    yield* feedWithin(h, id, { foods: foodsOwed(h, id, foods), deadline: 29.4, reach: REACH });
  }
  yield* h.send(h.clicks.walk(THIRTY_WAIT));
}

/**
 * Feeds the 6s its first food as it comes into reach. The player waits on (46,36), then walks up x=45 toward the 12s's
 * tile from 9.0 and feeds it on the way (user).
 */
function* meetSix(h: HealerApi, deadline: Deadline): ScriptSteps {
  yield* h.send(h.clicks.walk(SIX_WAIT));
  // a 6s out of render distance still needs its food
  while (foodsEaten(h, SIX) === 0 && !deadlinePassed(h, deadline)) {
    const six = h.game.healers.find(({ id, dying }) => id === SIX && !dying);
    if (six !== undefined && chebyshev(six.nextPosition, h.me.position) <= 1) {
      yield* feedUpTo(h, SIX, 1, deadline);
      continue;
    }
    const up = h.time >= UP_THE_LANE - TICK / 2;
    const heading = !up || sameTile(h.me.destination ?? h.me.position, TWELVE_FROM);
    yield* heading ? h.wait() : h.send(h.clicks.walk(TWELVE_FROM));
  }
}

/**
 * Guesses the second call's food on the 30s as it spawns, rather than waiting for the defender's call, and only then
 * calls the defender (user). Returns the call.
 */
function* feedThirtyGuessing(h: HealerApi, firstCall: PoisonFood): ScriptSteps<PoisonFood> {
  h.holdCalls();
  yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
  const food = guessPoison(h, firstCall);
  yield* feedReading(h, THIRTY, 1, { deadline: lastFreshSpawnClick(30.0) + TICK, food });
  h.keepCalling();
  return food();
}

// waits for the call to change from the one before, and returns the new one
function* waitForNewCall(h: HealerApi, previous: PoisonFood): ScriptSteps<PoisonFood> {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== previous, Infinity);
  return yield* h.hearCall();
}

// the 36s comes on the first spawn check after the 12s dies
function thirtySixSpawn(h: HealerApi): number {
  if (healersOut(h) >= THIRTY_SIX) {
    return (h.game.healers.find(({ id }) => id === THIRTY_SIX)?.spawnedOn ?? 0) * TICK;
  }
  const twelve = h.game.healers.find(({ id, dying }) => id === TWELVE && !dying);
  const death = twelve === undefined ? h.game.tick : deathAfter(twelve, 0, h.game.tick);
  return Math.max(spawnCheckAfter(death * TICK), 36.0);
}

// The 6s's two foods kill it between 54.0 and 60.0, which brings out the 60s on 60.0. The 18s or 24s can stand in for a
// 6s that wanders off.
const RESERVE_GOAL: ReserveGoal = {
  cap: 5,
  spawnOn: { [SIXTY]: Math.round(60.0 / TICK) },
  code: { [SIX]: 2, [EIGHTEEN]: 1, [TWENTY_FOUR]: 1 },
};
// the 6s's rps land at or after this, so they don't kill it before 54.0
const SIX_RP = 33.0;
// the latest the healer player feeds for the 60s's spawn, which leaves time for the 30s's rp
const SIXTY_FOODS_BY = 45.0;

/**
 * Feeds the healers whose deaths bring out the 60s on time, by the code the 6s. Each tick it plans again, so a healer
 * that wanders off can come back, or another takes the food instead.
 */
function* bringOutSixty(h: HealerApi, deadline: Deadline, tracker: PoisonTracker): ScriptSteps {
  let feeding: number | undefined;
  while (!deadlinePassed(h, deadline)) {
    const ticks = Math.floor((deadlineTime(deadline) - h.time) / TICK);
    const plan = planReserves(h, RESERVE_GOAL, ticks, { tracker });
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

interface CodeFoods {
  readonly deadline: Deadline;
  readonly tracker: PoisonTracker;
  /** How far from the player the healer may be. */
  readonly reach: number;
}

// the code's foods for the healer within reach, unless they would bring the 60s out off its time
function* feedCodeFoods(
  h: HealerApi,
  [healerId, foods]: readonly [number, number],
  { deadline, tracker, reach }: CodeFoods,
): ScriptSteps {
  const owed = foodsOwed(h, healerId, foods);
  const off = () => checksOff(h, RESERVE_GOAL, new Map([[healerId, owed]]), tracker);
  const fits = () => off() <= checksOff(h, RESERVE_GOAL, new Map(), tracker);
  if (owed > 0 && distanceTo(h, healerId) <= reach && fits()) {
    yield* feedOnceOut(h, healerId, owed, deadline);
  }
}

function distanceTo(h: HealerApi, healerId: number): number {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer === undefined ? Infinity : chebyshev(healer.position, h.me.position);
}

/**
 * Feeds the second call, 2 - 0 - 1 - 1(36) - 2(48) - 1: the 30s's and 36s's first foods in their windows, the 6s's two
 * that kill it in time for the 60s, and the 24s's and 30s's rps at or after their times. Returns the call.
 */
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, tracker: PoisonTracker): ScriptSteps<PoisonFood> {
  const call = yield* feedThirtyGuessing(h, firstCall);
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, thirtySixSpawn(h));
  yield* landAtOrAfter(h, SIX_RP);
  yield* bringOutSixty(h, toThirtySix, tracker);
  yield* h.send(h.clicks.walk(SPAWN_SIDE));
  yield* feedOnSpawn(h, THIRTY_SIX, 1, () => lastFreshSpawnClick(thirtySixSpawn(h)));
  yield* bringOutSixty(h, SIXTY_FOODS_BY, tracker);
  // a far healer, e.g. one relured onto the collector, waits until the others are done (user)
  const near = { deadline: SIXTY_FOODS_BY, tracker, reach: NEAR_REACH };
  yield* feedCodeFoods(h, [EIGHTEEN, EIGHTEEN_FOODS], near);
  yield* settleUntil(h, [SETTLE, TWENTY_FOUR], TWENTY_FOUR_RP);
  yield* feedCodeFoods(h, [TWENTY_FOUR, TWENTY_FOUR_FOODS], near);
  // a 36s missed in its window still gets its food before the 30s's rp
  yield* feedWithin(h, THIRTY_SIX, {
    foods: foodsOwed(h, THIRTY_SIX, 1),
    deadline: THIRTY_RP - 2 * TICK,
    reach: REACH,
  });
  yield* settleUntil(h, [SETTLE, THIRTY], THIRTY_RP);
  yield* feedOnSpawn(h, THIRTY, foodsOwed(h, THIRTY, THIRTY_FOODS), 51.0);
  for (const code of [
    [EIGHTEEN, EIGHTEEN_FOODS],
    [TWENTY_FOUR, TWENTY_FOUR_FOODS],
  ] as const) {
    yield* feedCodeFoods(h, code, { deadline: FAR_RPS_BY, tracker, reach: Infinity });
  }
  return call;
}

/**
 * Walks to the dispenser off runner paths, around the cannon's east side once a 30s or 36s with no target sees the way,
 * since one that relures onto the player follows it there and misses the reds.
 */
function* toTheDispenser(h: HealerApi): ScriptSteps {
  let around = false;
  while (chebyshev(h.me.position, HEALER_DISPENSER) > 1 && h.time < LAST_CALL - TICK / 2) {
    around ||= seenOnTheWay(h, ({ id, target }) => (id === THIRTY || id === THIRTY_SIX) && target === null);
    const to = around ? restockStep(h) : HEALER_DISPENSER;
    yield* sameTile(h.me.destination ?? h.me.position, to) ? h.wait() : h.send(h.clicks.walk(to));
  }
}

// the fewest foods in the code's range that let poison kill the 36s by the goal, else the most
function thirtySixFoods(h: HealerApi): number {
  const healer = h.game.healers.find(({ id, dying }) => id === THIRTY_SIX && !dying);
  if (healer === undefined) {
    return 0;
  }
  const { fewest, most } = THIRTY_SIX_LAST_FOODS;
  for (let foods = fewest; foods < most; foods++) {
    if (deathAfter(healer, foods, h.game.tick) <= GOAL_END) {
      return foods;
    }
  }
  return most;
}

/**
 * The last call, 0 - 0 - 0 - 0 - 0 - 1-3 - spam: the 36s's foods by the cubby, then the 60s until it dies, then
 * whichever healer poison kills last.
 */
function* feedLastCall(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  yield* h.send(h.clicks.walk(BY_THE_CUBBY));
  const call = yield* waitForNewCall(h, secondCall);
  const rpd = new Set<number>();
  yield* feedRpingStrays(h, [THIRTY_SIX, thirtySixFoods(h)], rpd);
  yield* feedRpingStrays(h, [SIXTY, h.me.count(call)], rpd);
  yield* killLateHealers(h);
}

// an earlier healer near the player that missed an rp and poison won't kill by the goal, e.g. a 30s, not rp'd yet
function strayNearby(h: HealerApi, rpd: ReadonlySet<number>, feeding: number): HealerView | undefined {
  return h.game.healers.find(
    (healer) =>
      !healer.dying &&
      healer.id < THIRTY_SIX &&
      healer.id !== feeding &&
      !rpd.has(healer.id) &&
      chebyshev(healer.position, h.me.position) <= STRAY_REACH &&
      foodsEaten(h, healer.id) < (CODE_FOODS[healer.id] ?? 0) &&
      deathTick(poisonEstimate(healer), h.game.tick) > GOAL_END,
  );
}

/**
 * Feeds the healer like feedUpTo, giving one rp first to each earlier healer that comes within reach and that poison
 * won't kill by the goal, e.g. one that missed its rp after following a teammate (user).
 */
function* feedRpingStrays(h: HealerApi, [healerId, foods]: readonly [number, number], rpd: Set<number>): ScriptSteps {
  const target = foodsEaten(h, healerId) + foods;
  for (;;) {
    let stray: HealerView | undefined;
    const spot = () => (stray = strayNearby(h, rpd, healerId)) !== undefined;
    const left = target - foodsEaten(h, healerId);
    if (left <= 0 || !(yield* stopWhen(spot, feedUpTo(h, healerId, left)))) {
      return;
    }
    rpd.add(stray!.id);
    h.note(`rp'd the ${stray!.id}'s stray in the last call`);
    yield* feedUpTo(h, stray!.id, 1, h.time + STRAY_SECONDS);
  }
}
