import { healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK, waveTick, eachTick } from "ba-sim/utils/basics";
import { guessPoison, NUFF_CALL } from "ba-sim/utils/calls";
import {
  bringOutReserves,
  feedFromTile,
  feedGuessingCall,
  feedNear,
  feedOnceOut,
  feedUpTo,
  feedWithOneClick,
  foodsOwed,
  headForSpawn,
  killLateHealers,
  landAtOrAfter,
  stockFirstCall,
  type ReserveGoal,
} from "ba-sim/utils/healer";
import {
  foodsEaten,
  healerNear,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  livingHealer,
  luredOntoRole,
  poisonTracker,
  type PoisonTracker,
  likelyTarget,
  expectFood,
} from "ba-sim/utils/penance";
import { calledRp, foodsSparingOne, playXEightLastFoods, restockXEight, W8_X_FOODS } from "ba-sim/presets";
import { AWAIT_SPAWN, SPAWN_MEET, THIRTY_WAIT } from "ba-sim/tiles";

/** Differences between the 2x and 3x codes. */
interface Code {
  /** First call takes before stocking. */
  readonly takes: number;
  /**
   * Whether to meet the 24s on (45,41), where def loops the 6s back for its rp, instead of at its spawn. 2x only gives
   * it 1-2 foods, which is better at the spawn.
   */
  readonly meetsTwentyFour: boolean;
  readonly twentyFour: (firstCall: PoisonFood, pinned: boolean) => TwentyFourPlan;
  /**
   * Whether to head southwest for the restock if a 30s or 36s is on you, so it can spray you and stay there (3x). Come
   * back to the cubby if you make it by 54.0.
   */
  readonly southWestRestock: boolean;
  /** 36s's second call foods, first one as it spawns. */
  readonly thirtySixSecondCall: number;
  /**
   * 36s's last foods after the restock. Whichever of the 30s and 36s is north of the cannon in the reds gets a tag, the
   * other gets the code's foods.
   */
  readonly thirtySixLast: number;
}

/** 24s's foods, depends on whether it goes for def first (pinned). */
interface TwentyFourPlan {
  readonly first: number;
  /** First call foods before the 6s's rp. */
  readonly beforeSixRp: number;
  readonly second: number;
  /** Whether to call for main's Nuff's at 30.0, holds the first call to feed the 30s. */
  readonly nuff: boolean;
}

// 24s's first call foods: 2 on tofu, or on worms if you alched the horn, otherwise 1
const TWO_X: Code = {
  takes: 2,
  meetsTwentyFour: false,
  southWestRestock: false,
  twentyFour: (firstCall) => {
    const first = firstCall === "poisoned-meat" ? 1 : 2;
    return { first, beforeSixRp: first, second: first === 1 ? 2 : 1, nuff: false };
  },
  thirtySixSecondCall: 1,
  thirtySixLast: 5,
};
// 3 takes leave 4 of each other food for second call. If the 24s is pinned, all 5 at once. If it's on you, 3, and the
// spare first call food goes on the 30s with main's Nuff's.
const THREE_X: Code = {
  takes: 3,
  meetsTwentyFour: true,
  southWestRestock: true,
  twentyFour: (_, pinned) =>
    pinned ? { first: 5, beforeSixRp: 5, second: 0, nuff: false } : { first: 3, beforeSixRp: 2, second: 1, nuff: true },
  thirtySixSecondCall: 2,
  thirtySixLast: 4,
};

/**
 * 2x: 4(24) 9 1 1/2 // 0 0 1(33) 2/1(39) 1 1 // 3x restock // 0 0 0 0 4(57)[63] 5(51)[57] spam.
 * 3x (toggle): 4(24) 9 1 5/3 0/1 // 0 0 1(33) 0/1(33) 1/0 2 // 3x restock // 0 0 0 0 4 4(51)[57] spam.
 * 9 on the 12s brings out the 36s on 36.0, 4 on the 6s brings out the 54s on 54.0. Alch the horn, feed the 6s as def
 * loops it to the east wall.
 */
export default healerScript({
  id: "w8-x-healer",
  name: "X healer",
  role: "healer",
  waves: [8],
  formats: ["DuoAtt"],
  codes: [
    {
      text: "W8 alch 2x (36 54)\n4(24) 9 1 1/2\n0 0 1(33) 2/1(39) 1 1\n3x left click restock\n+0 0 0 0 4(57)[63] 5(51)[57] spam",
      end: 69.0,
    },
    {
      text: "W8 alch 3x (36 54)\n4(24) 9 1 5/3 0/1\n0 0 1(33) 0/1(33) 1/0 2\n3x left click restock\n+0 0 0 0 4 4(51)[57] spam",
      end: 69.0,
      toggle: "threeX",
    },
  ],
  params: { threeX: { kind: "toggle", label: "3x code", default: false } },
  *run(h, { threeX }) {
    expectFood(h, W8_X_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker, threeX ? THREE_X : TWO_X));
  },
});

function* play(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  const firstCall = yield* stockFirstCall(h, code.takes, { alch: true });
  const twentyFour = yield* feedFirstCall(h, firstCall, code);
  const call = yield* feedSecondCall(h, { firstCall, twentyFour, code, tracker });
  const restocked = yield* restockXEight(h, { call, southWest: code.southWestRestock });
  const rps = () => rpsOwed(h, twentyFour.first + twentyFour.second);
  const lastFoods = { restocked, thirtySixLast: code.thirtySixLast, toTheCubby: code.southWestRestock, rps };
  yield* playXEightLastFoods(h, lastFoods);
  yield* killLateHealers(h, { food: guessPoison(h, call) });
}

const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR, THIRTY, THIRTY_SIX, FIFTY_FOUR] = [1, 2, 3, 4, 5, 6, 7];
// wait here while def loops the 6s around trap to the east wall
const SIX_WAIT = tile(46, 37);
// click the 6s once it's this close on its way to def
const SIX_CLOSE = 4;
const SIX_FIRST_FOODS = 3;
const SIX_FOODS = 4;
// 12s's foods before the 18s's first, finish the rest after so it dies by 36.0 for the 36s
const TWELVE_EARLY_FOODS = 6;
const TWELVE_FOODS = 9;
// beside the 18s's spawn, it chases def west
const BY_EIGHTEEN_SPAWN = tile(42, 44);
const TO_EIGHTEEN = 17.4;
// beside the 30s's spawn, for the food held by main's Nuff's. no need to guess
const NUFF_WAIT = tile(43, 44);
const FIRST_CALL_ENDS = 29.4;
// how far to go for a first call healer's last foods
const CATCH_UP_REACH = 8;

/**
 * First call, 4(24) 9 1, then the 24s's foods if you meet it on (45,41), where def loops the 6s back for its rp.
 * Returns the 24s's plan.
 */
function* feedFirstCall(h: HealerApi, firstCall: PoisonFood, code: Code): ScriptSteps<TwentyFourPlan> {
  yield* h.startWalking(SIX_WAIT);
  const six = () => livingHealer(h, SIX);
  yield* h.waitUntil(() => six() !== undefined && chebyshev(six()!.position, h.me.position) <= SIX_CLOSE, Infinity);
  yield* feedUpTo(h, SIX, SIX_FIRST_FOODS, { deadline: TO_EIGHTEEN });
  // click the 12s once on the tick the 6s's 3rd food lands, meets it by (45,41) in time
  yield* feedWithOneClick(h, TWELVE, TWELVE_EARLY_FOODS, { deadline: TO_EIGHTEEN });
  yield* headForSpawn(h, EIGHTEEN, BY_EIGHTEEN_SPAWN);
  yield* feedOnceOut(h, EIGHTEEN, 1, { deadline: lastFreshSpawnClick(18.0), direct: true });
  yield* feedOnceOut(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), {
    deadline: () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0),
    direct: true,
  });
  const twentyFour = code.twentyFour(firstCall, code.meetsTwentyFour && (yield* meetTwentyFour(h)));
  if (twentyFour.nuff) {
    h.chat(NUFF_CALL);
  }
  const firstCallFoods = { deadline: FIRST_CALL_ENDS, reach: CATCH_UP_REACH, direct: true } as const;
  if (code.meetsTwentyFour) {
    yield* feedFromTile(h, TWENTY_FOUR, twentyFour.beforeSixRp, {
      at: SPAWN_MEET,
      deadline: () => (staysAway(h, TWENTY_FOUR) ? 0 : FIRST_CALL_ENDS),
    });
    // poison it even if it isn't coming to you, before going back to rp the 6s
    yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, 1), firstCallFoods);
  } else {
    yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: lastFreshSpawnClick(24.0), direct: true });
    yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, twentyFour.beforeSixRp), firstCallFoods);
  }
  // 12s must die by 36.0 for the 36s, 6s's rp brings out the 54s on 54.0
  for (const [id, foods] of [
    [TWELVE, TWELVE_FOODS],
    [SIX, SIX_FOODS],
    [EIGHTEEN, 1],
    [TWENTY_FOUR, twentyFour.first],
  ] as const) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), firstCallFoods);
  }
  yield* h.startWalking(twentyFour.nuff ? NUFF_WAIT : THIRTY_WAIT);
  if (twentyFour.nuff) {
    yield* feedOnceOut(h, THIRTY, 1, { deadline: lastFreshSpawnClick(30.0), direct: true });
  }
  return twentyFour;
}

// 24s has picked its first target by now
const FIRST_PICK_BY = 25.2;

// walk to (45,41) to meet the 24s, returns whether it's on def
function* meetTwentyFour(h: HealerApi): ScriptSteps<boolean> {
  yield* h.startWalking(SPAWN_MEET);
  const healer = () => livingHealer(h, TWENTY_FOUR);
  const picked = () => {
    const fresh = healer();
    return fresh !== undefined && (likelyTarget(h, fresh) !== null || fresh.sprayed !== null);
  };
  yield* h.waitUntil(() => picked() || h.time >= FIRST_PICK_BY - TICK / 2, Infinity);
  const spawned = healer();
  return spawned !== undefined && luredOntoRole(h, spawned, "defender");
}

// if the 24s isn't on anyone by now, go feed it instead of waiting
const STAYS_AWAY_FROM = 25.8;

// whether an unfed healer isn't on you or def by the time you'd meet it
function staysAway(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  const coming = healer !== undefined && (luredOntoRole(h, healer, "defender") || luredOntoRole(h, healer, "healer"));
  return !coming && foodsEaten(h, id) === 0 && h.time >= STAYS_AWAY_FROM - TICK / 2;
}

interface SecondCall {
  readonly firstCall: PoisonFood;
  readonly twentyFour: TwentyFourPlan;
  readonly code: Code;
  readonly tracker: PoisonTracker;
}

// 18s's rp and the 24s's second call foods: 2 if it only had 1 in first call, otherwise 1 at 39, or 2 at 33 if it's
// beside you
const EIGHTEEN_RP = 33.0;
const EIGHTEEN_FOODS = 2;
const TWENTY_FOUR_RP = 39.0;
const NEXT_TO = 1;
const SECOND_CALL_REACH = 8;
const LEAVE_FOR_RESTOCK = 39.0;
const RP_ON_THE_WAY_BY = 41.4;
// if the 6s missed its 4(24), feed it more in second call so it dies by 54.0 for the 54s
const SIX_BY_FIFTY_FOUR: ReserveGoal = { spawnOn: { [FIFTY_FOUR]: waveTick(54.0) }, code: { [SIX]: 0 } };

/**
 * Second call, 0 0 1(33) 2/1(39) 1 1. First foods on the 30s and 36s land in their windows, 18s's rp at 33.
 * 24s gets 2, or 1 at 39 if it had 2 in first call, or 2 at 33 if it's beside you. For 3x, none on the 24s and 2 on the
 * 36s. Returns the call.
 */
function* feedSecondCall(h: HealerApi, { firstCall, twentyFour, code, tracker }: SecondCall): ScriptSteps<PoisonFood> {
  const call = yield* feedGuessingCall(h, firstCall, { healerId: THIRTY, spawnTime: 30.0 });
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0);
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, toThirtySix, tracker);
  const near = { deadline: toThirtySix, reach: SECOND_CALL_REACH, direct: true } as const;
  yield* landAtOrAfter(h, EIGHTEEN_RP, EIGHTEEN);
  // save one for the 36s's first food, whoever goes short needs an rp
  yield* feedNear(h, EIGHTEEN, foodsSparingOne(h, foodsOwed(h, EIGHTEEN, EIGHTEEN_FOODS), THIRTY_SIX), near);
  const twentyFourTotal = twentyFour.first + twentyFour.second;
  const besideEarly = !twentyFour.nuff && twentyFour.first === 2 && healerNear(h, TWENTY_FOUR, NEXT_TO);
  const atThirtyThree = twentyFourAtThirtyThree(twentyFour, besideEarly);
  if (atThirtyThree > 0) {
    yield* feedNear(h, TWENTY_FOUR, foodsSparingOne(h, foodsOwed(h, TWENTY_FOUR, atThirtyThree), THIRTY_SIX), near);
  }
  yield* headForSpawn(h, THIRTY_SIX, AWAIT_SPAWN);
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: lastFreshSpawnClick(36.0), direct: true });
  const beforeRestock = { deadline: LEAVE_FOR_RESTOCK, reach: SECOND_CALL_REACH, direct: true } as const;
  yield* feedNear(h, THIRTY_SIX, foodsOwed(h, THIRTY_SIX, code.thirtySixSecondCall), beforeRestock);
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, LEAVE_FOR_RESTOCK, tracker);
  // e.g. 2x's second rp, or a first call food the 24s missed in 3x
  if (atThirtyThree < twentyFourTotal && foodsOwed(h, TWENTY_FOUR, twentyFourTotal) > 0) {
    yield* landAtOrAfter(h, TWENTY_FOUR_RP, TWENTY_FOUR);
  }
  // if it's on the way to the dispenser, rp it as you go, e.g. on coll west of the cannon
  const onTheWay = towardTheDispenser(h, TWENTY_FOUR);
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, twentyFourTotal), {
    deadline: onTheWay ? RP_ON_THE_WAY_BY : LEAVE_FOR_RESTOCK,
    reach: onTheWay ? Infinity : SECOND_CALL_REACH,
    direct: true,
  });
  return call;
}

// 24s's foods by 33, all of them if you called for Nuff's. Spaced foods poison longer, so after 1 first call food, 2x's
// second rp waits for 39 too.
function twentyFourAtThirtyThree({ first, second, nuff }: TwentyFourPlan, besideEarly: boolean): number {
  if (nuff) {
    return first + second;
  }
  if (besideEarly) {
    return first + 2;
  }
  return first === 1 ? 2 : 0;
}

// whether it's southwest of you, toward the dispenser
function towardTheDispenser(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && healer.position.y < h.me.position.y && healer.position.x <= h.me.position.x;
}

// 18s and 24s left short because you saved a food for the 36s, and how many they need
function rpsOwed(h: HealerApi, twentyFourTotal: number): ReadonlyMap<number, number> {
  if (!calledRp(h)) {
    return new Map();
  }
  const owed = [
    [EIGHTEEN, foodsOwed(h, EIGHTEEN, EIGHTEEN_FOODS)],
    [TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, twentyFourTotal)],
  ] as const;
  return new Map(owed.filter(([, foods]) => foods > 0));
}
