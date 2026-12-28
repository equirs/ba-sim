import { healerScript, type HealerApi, type HealerView, type PoisonFood, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, TICK, waveTick, eachTick, stopWhen } from "ba-sim/utils/basics";
import { waitForNewCall } from "ba-sim/utils/calls";
import {
  bringOutReserves,
  feedCodeFoods,
  feedFromTile,
  feedGuessingCall,
  feedNear,
  feedOnceOut,
  feedUpTo,
  foodsOwed,
  headForSpawn,
  inNarnia,
  killLateHealers,
  landAtOrAfter,
  meetSix,
  restockLastCall,
  settleUntil,
  stockFirstCall,
  toTheDispenserAround,
  type ReserveGoal,
} from "ba-sim/utils/healer";
import {
  deathTickAfter,
  deathTick,
  foodsEaten,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  livingHealer,
  poisonEstimate,
  poisonTracker,
  spawnCheckAfter,
  type PoisonTracker,
  expectFood,
} from "ba-sim/utils/penance";
import { AWAIT_SPAWN, CANNON_CUBBY, SPAWN_MEET, THIRTY_WAIT } from "ba-sim/tiles";
import { W8_NO_X_FOODS } from "ba-sim/presets";

/**
 * 1 - 9 - 1 - 1 // 2 - 0 - 1 - 1(36) - 2(48) - 1 // 0 - 0 - 0 - 0 - 0 - 1-3 - spam.
 * 9 on the 12s brings out the 36s at 36.0, 3 on the 6s brings out the 60s at 60.0. 13-13 restock, then just enough on
 * the 36s and spam the 60s.
 */
export default healerScript({
  id: "w8-no-x-healer",
  name: "No X healer",
  role: "healer",
  waves: [8],
  formats: ["DuoAtt"],
  codes: [
    {
      text: "W8 1x (36 60)\n1 9 1 1\n2 0 1 1(36) 2(48) 1\n13-13 restock\n0 0 0 0 0 1-3 spam",
      end: 75.0,
    },
  ],
  *run(h) {
    expectFood(h, W8_NO_X_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker));
  },
});

const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR, THIRTY, THIRTY_SIX, SIXTY] = [1, 2, 3, 4, 5, 6, 7];
// restock 13 of the other two foods, keep 3 of whichever you have most of
const RESTOCK = { full: 13, kept: 3 };
// last call change
const LAST_CALL = 60.0;

function* play(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  // 1x: take 5 of the call and stock for a total of 12
  const firstCall = yield* stockFirstCall(h, 1);
  yield* feedFirstCall(h);
  const secondCall = yield* feedSecondCall(h, firstCall, tracker);
  yield* toTheDispenserAround(h, [THIRTY, THIRTY_SIX], LAST_CALL);
  yield* restockLastCall(h, secondCall, RESTOCK);
  yield* feedLastCall(h, secondCall);
}

// leave the 6s to wait for the 12s
const TO_TWELVE = 11.4;
const TWELVE_FOODS = 9;
// 12s's foods before the 18s's first, finish the rest after
const TWELVE_EARLY_FOODS = 6;
// first call foods for the 6s, 18s and 24s
const FIRST_CALL_FOODS: readonly (readonly [number, number])[] = [
  [SIX, 1],
  [EIGHTEEN, 1],
  [TWENTY_FOUR, 1],
];
// how far to go for a healer that still needs food
const REACH = 4;

/**
 * First call, 1 - 9 - 1 - 1, first foods land in their windows.
 * Walk straight at healers, bumping runners doesn't matter here. Just don't phase the def on trap food, feedUpTo
 * handles that.
 */
function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* meetSix(h, TO_TWELVE);
  // 12s comes to you here, don't go up to its spawn
  const toEighteen = () => leaveForFreshSpawn(h, EIGHTEEN, 18.0);
  yield* feedFromTile(h, TWELVE, TWELVE_EARLY_FOODS, { at: SPAWN_MEET, deadline: toEighteen });
  yield* headForSpawn(h, EIGHTEEN, AWAIT_SPAWN);
  yield* feedOnceOut(h, EIGHTEEN, 1, { deadline: lastFreshSpawnClick(18.0), direct: true });
  yield* feedOnceOut(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), {
    deadline: () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0),
    direct: true,
  });
  yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: lastFreshSpawnClick(24.0), direct: true });
  // 12s must die by 36.0 for the 36s, so finish it first
  yield* feedOnceOut(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), { deadline: 29.4, direct: true });
  for (const [id, foods] of FIRST_CALL_FOODS) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: 29.4, reach: REACH, direct: true });
  }
  yield* h.startWalking(THIRTY_WAIT);
}

// 6s's two foods kill it between 54.0 and 60.0 to bring out the 60s on 60.0. If it wanders off, use the 18s or 24s
// instead.
const RESERVE_GOAL: ReserveGoal = {
  spawnOn: { [SIXTY]: waveTick(60.0) },
  code: { [SIX]: 2, [EIGHTEEN]: 1, [TWENTY_FOUR]: 1 },
};
// rp the 6s at or after this so it doesn't die before 54.0
const SIX_RP = 33.0;
// latest food for the 60s's spawn, leaves time for the 30s's rp
const SIXTY_FOODS_BY = 45.0;

// second call foods, including the ones before
const EIGHTEEN_FOODS = 2;
const TWENTY_FOUR_FOODS = 2;
const THIRTY_FOODS = 2;
// second call rps land at or after these
const TWENTY_FOUR_RP = 36.0;
const THIRTY_RP = 48.0;
// how far to go for a code food before the 30s's rp, and when to stop going further out after it
const NEAR_REACH = 8;
const FAR_RPS_BY = 52.8;

/**
 * Second call, 2 - 0 - 1 - 1(36) - 2(48) - 1. First foods on the 30s and 36s land in their windows, 6s gets 2 for the
 * 60s, rps at or after their times. Returns the call.
 */
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, tracker: PoisonTracker): ScriptSteps<PoisonFood> {
  const call = yield* feedGuessingCall(h, firstCall, { healerId: THIRTY, spawnTime: 30.0 });
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, thirtySixSpawn(h));
  yield* landAtOrAfter(h, SIX_RP, SIX);
  yield* bringOutReserves(h, RESERVE_GOAL, toThirtySix, tracker);
  yield* headForSpawn(h, THIRTY_SIX, AWAIT_SPAWN);
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: () => lastFreshSpawnClick(thirtySixSpawn(h)), direct: true });
  yield* bringOutReserves(h, RESERVE_GOAL, SIXTY_FOODS_BY, tracker);
  // leave far healers until the others are done, e.g. one on the coll
  const near = { deadline: SIXTY_FOODS_BY, tracker, reach: NEAR_REACH };
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...near, healerId: EIGHTEEN, foods: EIGHTEEN_FOODS });
  yield* settleUntil(h, TWENTY_FOUR_RP, { at: SPAWN_MEET, healerId: TWENTY_FOUR });
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...near, healerId: TWENTY_FOUR, foods: TWENTY_FOUR_FOODS });
  // if you missed the 36s's window, still feed it before the 30s's rp
  yield* feedNear(h, THIRTY_SIX, foodsOwed(h, THIRTY_SIX, 1), {
    deadline: THIRTY_RP - 2 * TICK,
    reach: REACH,
    direct: true,
  });
  yield* settleUntil(h, THIRTY_RP, { at: SPAWN_MEET, healerId: THIRTY });
  yield* feedOnceOut(h, THIRTY, foodsOwed(h, THIRTY, THIRTY_FOODS), { deadline: 51.0, direct: true });
  const far = { deadline: FAR_RPS_BY, tracker, reach: Infinity };
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...far, healerId: EIGHTEEN, foods: EIGHTEEN_FOODS });
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...far, healerId: TWENTY_FOUR, foods: TWENTY_FOUR_FOODS });
  return call;
}

// 36s comes on the first check after the 12s dies
function thirtySixSpawn(h: HealerApi): number {
  if (h.game.healersOut >= THIRTY_SIX) {
    return (h.game.healer(THIRTY_SIX)?.spawnedOn ?? 0) * TICK;
  }
  const twelve = livingHealer(h, TWELVE);
  const death = twelve === undefined ? h.game.tick : deathTickAfter(twelve, 0, h.game.tick);
  return Math.max(spawnCheckAfter(death * TICK), 36.0);
}

/**
 * Last call, 0 - 0 - 0 - 0 - 0 - 1-3 - spam: feed the 36s by the cubby, spam the 60s until it dies, then whoever poison
 * kills last. If the 36s went west, head for it right after the restock.
 */
function* feedLastCall(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  yield* headForThirtySix(h, () => h.heard !== null && h.heard !== secondCall);
  const call = yield* waitForNewCall(h, secondCall);
  const rpd = new Set<number>();
  if (inNarnia(h, THIRTY_SIX)) {
    yield* feedWestThirtySix(h, rpd);
  } else {
    yield* feedRpingStrays(h, [THIRTY_SIX, foodsToKill(h, GOAL_END, THIRTY_SIX_LAST_FOODS)], rpd);
  }
  yield* feedRpingStrays(h, [SIXTY, h.me.count(call)], rpd);
  yield* killLateHealers(h);
}

// go to the cubby, or after the 36s if it went west, until the call changes
function* headForThirtySix(h: HealerApi, called: () => boolean): ScriptSteps {
  do {
    const to = inNarnia(h, THIRTY_SIX) ? livingHealer(h, THIRTY_SIX)!.position : CANNON_CUBBY;
    yield* sameTile(h.me.destination ?? h.me.position, to) ? h.wait() : h.startWalking(to);
  } while (!called());
}

// a trip west for the 36s already costs this much, so spend the rest of the food on the 60s
const WEST_END = waveTick(81.0);

// it may come back by the time you reach it, so pick how many after the first food
function* feedWestThirtySix(h: HealerApi, rpd: Set<number>): ScriptSteps {
  yield* feedRpingStrays(h, [THIRTY_SIX, 1], rpd);
  const goal = inNarnia(h, THIRTY_SIX) ? WEST_END : GOAL_END;
  yield* feedRpingStrays(h, [THIRTY_SIX, foodsToKill(h, goal, { fewest: 0, most: 2 })], rpd);
  if (h.game.healer(SIXTY) === undefined) {
    // you can't see the 60s from the west side
    yield* stopWhen(() => h.game.healer(SIXTY) !== undefined, h.walkTo(CANNON_CUBBY));
  }
}

const STRAY_SECONDS = 3.0;

/**
 * Like feedUpTo, but first rp any earlier healer that comes close and won't die by the goal, e.g. one that was
 * following a teammate.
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
    yield* feedUpTo(h, stray!.id, 1, { deadline: h.time + STRAY_SECONDS });
  }
}

// main's cape stalls for this end
const GOAL_END = waveTick(75.0);
// how much food each healer should have by the end of the code, any less means it missed an rp
const CODE_FOODS: Readonly<Record<number, number>> = {
  [SIX]: 3,
  [TWELVE]: 9,
  [EIGHTEEN]: 2,
  [TWENTY_FOUR]: 2,
  [THIRTY]: 2,
};
// how far and how long to go for a stray rp in the last call
const STRAY_REACH = 4;

// earlier healer nearby that missed an rp and won't die by the goal, e.g. a 30s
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

// 36s's last call foods, depends on how many reds hit it while lured east of the cannon
const THIRTY_SIX_LAST_FOODS = { fewest: 1, most: 3 };

// fewest foods that still kill the 36s by the goal, otherwise the most
function foodsToKill(h: HealerApi, goal: number, { fewest, most }: typeof THIRTY_SIX_LAST_FOODS): number {
  const healer = livingHealer(h, THIRTY_SIX);
  if (healer === undefined) {
    return 0;
  }
  for (let foods = fewest; foods < most; foods++) {
    if (deathTickAfter(healer, foods, h.game.tick) <= goal) {
      return foods;
    }
  }
  return most;
}
