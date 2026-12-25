import { healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK, waveTick, eachTick } from "ba-sim/utils/basics";
import { guessPoison } from "ba-sim/utils/calls";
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
} from "ba-sim/utils/penance";
import { calledRp, foodsSparingOne, playXEightLastFoods, restockXEight } from "ba-sim/presets";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const FIFTY_FOUR = 7;
// where the player waits while the defender lures the 6s around the trap to the east wall
const SIX_WAIT = tile(46, 37);
// the 6s comes this close on its way to the defender before its first click
const SIX_CLOSE = 4;
const SIX_FIRST_FOODS = 3;
const SIX_FOODS = 4;
// the 12s's foods before the 18s's first, then the rest, which kill it by 36.0 for the 36s
const TWELVE_EARLY_FOODS = 6;
const TWELVE_FOODS = 9;
const SPAWN_SIDE = tile(43, 43);
// beside the 18s's spawn, as it chases the defender west
const BY_EIGHTEEN_SPAWN = tile(42, 44);
const TO_EIGHTEEN = 17.4;
// one click from the 30s, so a wrong guess still leaves time for the other food
const THIRTY_WAIT = tile(44, 43);
// beside the 30s's spawn, for the food held by the main's Nuff's, which needs no guess
const NUFF_WAIT = tile(43, 44);
const FIRST_CALL_ENDS = 29.4;
// the 24s picks its first target by then
const FIRST_PICK_BY = 25.2;
// a 24s following no one by then gets fed where it is, rather than waited for
const STAYS_AWAY_FROM = 25.8;
// how far the player goes for a first call healer's last foods
const CATCH_UP_REACH = 8;
// The 18s's rp and the 24s's second call foods: 2 after a 1 food first call, else 1 at 39, or 2 at 33 with the 24s
// beside the player
const EIGHTEEN_RP = 33.0;
const EIGHTEEN_FOODS = 2;
const TWENTY_FOUR_RP = 39.0;
const NEXT_TO = 1;
const SECOND_CALL_REACH = 8;
const LEAVE_FOR_RESTOCK = 39.0;
const RP_ON_THE_WAY_BY = 41.4;

/** What the 2x and 3x codes do differently. */
interface Code {
  /** The first call's takes before the Stock-Up. */
  readonly takes: number;
  /**
   * Whether the player meets the 24s on (45,41), where the defender loops the 6s back for its rp, rather than run up to
   * its spawn. The 2x code's 1 or 2 foods are better at the spawn.
   */
  readonly meetsTwentyFour: boolean;
  readonly twentyFour: (firstCall: PoisonFood, pinned: boolean) => TwentyFourPlan;
  /**
   * Whether the player starts for the restock south-west when a 30s or 36s follows, which lets it spray the player and
   * stay (3x code), and comes back to the cubby when there by 54.0.
   */
  readonly southWestRestock: boolean;
  /** The 36s's second call foods, the first as it spawns. */
  readonly thirtySixSecondCall: number;
  /**
   * The 36s's last foods after the restock. The one of the 30s and 36s north of the cannon in the reds gets a tag, the
   * other the code's foods.
   */
  readonly thirtySixLast: number;
}

/** The 24s's foods, by whether its first target is the defender, which pins it. */
interface TwentyFourPlan {
  readonly first: number;
  /** The first call's foods before the 6s's rp. */
  readonly beforeSixRp: number;
  readonly second: number;
  /** Whether the healer player calls for the main's Nuff's at 30.0, which holds the first call for the 30s's food. */
  readonly nuff: boolean;
}

// the 24s's first call foods: 2 on tofu, or on worms with the horn alched, else 1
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
// The first call's 3 takes leave 4 of each other food for the second call. A pinned 24s takes its 5 at once; one on the
// player takes 3, and the first call's spare food goes on the 30s under the main's Nuff's.
const THREE_X: Code = {
  takes: 3,
  meetsTwentyFour: true,
  southWestRestock: true,
  twentyFour: (_, pinned) =>
    pinned ? { first: 5, beforeSixRp: 5, second: 0, nuff: false } : { first: 3, beforeSixRp: 2, second: 1, nuff: true },
  thirtySixSecondCall: 2,
  thirtySixLast: 4,
};
const NUFF_CALL = "nuff";

/**
 * The healer's half of W8 X, with the 2x code 4(24) 9 1 1/2 // 0 0 1(33) 2/1(39) 1 1 // 3x restock // 0 0 0 0 4(57)[63]
 * 5(51)[57] spam. The 12s's 9 foods bring out the 36s on 36.0 and the 6s's 4 the 54s on 54.0. It alchs the horn, takes
 * the first call twice and stocks up, and feeds the 6s as the defender loops it around to the east wall. The 3x code
 * (toggle) takes the first call 3 times: 4(24) 9 1 5/3 0/1 // 0 0 1(33) 0/1(33) 1/0 2 // 3x restock // 0 0 0 0 4
 * 4(51)[57] spam.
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
    h.keepCalling();
    // counts the healers' hitsplats from the start, as a healer player does
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker, threeX ? THREE_X : TWO_X));
  },
});

function* play(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.waitUntilTime(0.6);
  yield* h.alchHorn();
  const firstCall = yield* stockFirstCall(h, code.takes);
  const twentyFour = yield* feedFirstCall(h, firstCall, code);
  const call = yield* feedSecondCall(h, { firstCall, twentyFour, code, tracker });
  const restocked = yield* restockXEight(h, { call, southWest: code.southWestRestock });
  const rps = () => rpsOwed(h, twentyFour.first + twentyFour.second);
  const lastFoods = { restocked, thirtySixLast: code.thirtySixLast, toTheCubby: code.southWestRestock, rps };
  yield* playXEightLastFoods(h, lastFoods);
  yield* killLateHealers(h, { food: guessPoison(h, call) });
}

// A 6s that missed its 4(24) gets extra second call food, so it dies by 54.0 for the 54s
const SIX_BY_FIFTY_FOUR: ReserveGoal = { cap: 5, spawnOn: { [FIFTY_FOUR]: waveTick(54.0) }, code: { [SIX]: 0 } };

/**
 * Feeds the first call, 4(24) 9 1, and the 24s's foods met on (45,41), where the defender loops the 6s back for its rp.
 * Returns the 24s's plan.
 */
function* feedFirstCall(h: HealerApi, firstCall: PoisonFood, code: Code): ScriptSteps<TwentyFourPlan> {
  yield* h.send(h.clicks.walk(SIX_WAIT));
  const six = () => livingHealer(h, SIX);
  yield* h.waitUntil(() => six() !== undefined && chebyshev(six()!.position, h.me.position) <= SIX_CLOSE, Infinity);
  yield* feedUpTo(h, SIX, SIX_FIRST_FOODS, { deadline: TO_EIGHTEEN });
  // one click for the 12s on the tick the 6s's 3rd food lands, which meets it by (45,41) in time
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
    // one that isn't coming still gets poisoned, before the 6s's rp back on the tile
    yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, 1), firstCallFoods);
  } else {
    yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: lastFreshSpawnClick(24.0), direct: true });
    yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, twentyFour.beforeSixRp), firstCallFoods);
  }
  // the 12s's death by 36.0 brings out the 36s, and the 6s's rp the 54s on 54.0
  for (const [id, foods] of [
    [TWELVE, TWELVE_FOODS],
    [SIX, SIX_FOODS],
    [EIGHTEEN, 1],
    [TWENTY_FOUR, twentyFour.first],
  ] as const) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), firstCallFoods);
  }
  yield* h.send(h.clicks.walk(twentyFour.nuff ? NUFF_WAIT : THIRTY_WAIT));
  if (twentyFour.nuff) {
    yield* feedOnceOut(h, THIRTY, 1, { deadline: lastFreshSpawnClick(30.0), direct: true });
  }
  return twentyFour;
}

// whether the unfed healer follows neither the healer player nor the defender by the time they'd meet it
function staysAway(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  const coming = healer !== undefined && (luredOntoRole(h, healer, "defender") || luredOntoRole(h, healer, "healer"));
  return !coming && foodsEaten(h, id) === 0 && h.time >= STAYS_AWAY_FROM - TICK / 2;
}

// Walks to (45,41) to meet the 24s, and returns whether its first target is the defender
function* meetTwentyFour(h: HealerApi): ScriptSteps<boolean> {
  yield* h.send(h.clicks.walk(SPAWN_MEET));
  const healer = () => livingHealer(h, TWENTY_FOUR);
  const picked = () => healer() !== undefined && (healer()!.target !== null || healer()!.sprayed !== null);
  yield* h.waitUntil(() => picked() || h.time >= FIRST_PICK_BY - TICK / 2, Infinity);
  const spawned = healer();
  return spawned !== undefined && luredOntoRole(h, spawned, "defender");
}

interface SecondCall {
  readonly firstCall: PoisonFood;
  readonly twentyFour: TwentyFourPlan;
  readonly code: Code;
  readonly tracker: PoisonTracker;
}

/**
 * Feeds the second call, 0 0 1(33) 2/1(39) 1 1. The 30s's and 36s's first foods land in their windows, and the 18s's rp
 * at 33. The 24s gets 2, or 1 at 39 after a 2 food first call, or 2 at 33 beside the player. In the 3x code the 24s
 * needs none, and the 36s gets 2. Returns the call.
 */
function* feedSecondCall(h: HealerApi, { firstCall, twentyFour, code, tracker }: SecondCall): ScriptSteps<PoisonFood> {
  const call = yield* feedGuessingCall(h, [THIRTY, 30.0], firstCall);
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0);
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, toThirtySix, tracker);
  const near = { deadline: toThirtySix, reach: SECOND_CALL_REACH, direct: true } as const;
  yield* landAtOrAfter(h, EIGHTEEN_RP, EIGHTEEN);
  // one food of the call stays for the 36s's first, and a healer it cuts short is an rp
  yield* feedNear(h, EIGHTEEN, foodsSparingOne(h, foodsOwed(h, EIGHTEEN, EIGHTEEN_FOODS), THIRTY_SIX), near);
  const twentyFourTotal = twentyFour.first + twentyFour.second;
  const besideEarly = !twentyFour.nuff && twentyFour.first === 2 && healerNear(h, TWENTY_FOUR, NEXT_TO);
  const atThirtyThree = twentyFourAtThirtyThree(twentyFour, besideEarly);
  if (atThirtyThree > 0) {
    yield* feedNear(h, TWENTY_FOUR, foodsSparingOne(h, foodsOwed(h, TWENTY_FOUR, atThirtyThree), THIRTY_SIX), near);
  }
  yield* headForSpawn(h, THIRTY_SIX, SPAWN_SIDE);
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: lastFreshSpawnClick(36.0), direct: true });
  const beforeRestock = { deadline: LEAVE_FOR_RESTOCK, reach: SECOND_CALL_REACH, direct: true } as const;
  yield* feedNear(h, THIRTY_SIX, foodsOwed(h, THIRTY_SIX, code.thirtySixSecondCall), beforeRestock);
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, LEAVE_FOR_RESTOCK, tracker);
  // e.g. a 2x code's second rp, or a 3x code's first call food the 24s missed
  if (atThirtyThree < twentyFourTotal && foodsOwed(h, TWENTY_FOUR, twentyFourTotal) > 0) {
    yield* landAtOrAfter(h, TWENTY_FOUR_RP, TWENTY_FOUR);
  }
  // one by the dispenser's way, e.g. on the collector west of the cannon, gets its rp on the way
  const onTheWay = towardTheDispenser(h, TWENTY_FOUR);
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, twentyFourTotal), {
    deadline: onTheWay ? RP_ON_THE_WAY_BY : LEAVE_FOR_RESTOCK,
    reach: onTheWay ? Infinity : SECOND_CALL_REACH,
    direct: true,
  });
  return call;
}

// the 18s and 24s left short when a food stayed for the 36s, by the foods they're owed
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

// The 24s's foods by 33: after Nuff's, all of them. Spaced foods poison longer, so after a 1 food first call the 2x code's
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

// whether the healer stands south-west of the player, toward the dispenser
function towardTheDispenser(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && healer.position.y < h.me.position.y && healer.position.x <= h.me.position.x;
}
