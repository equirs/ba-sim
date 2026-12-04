import {
  chebyshev,
  healerScript,
  sameTile,
  TICK,
  tile,
  waveTick,
  type HealerApi,
  type PoisonFood,
  type ScriptSteps,
} from "ba-sim";
import {
  bringOutReserves,
  checksOff,
  deathAfter,
  distanceTo,
  eachTick,
  feedCodeFoods,
  feedFromTile,
  feedGuessingCall,
  feedNear,
  feedOnceOut,
  foodsEaten,
  foodsOwed,
  isLiving,
  landAtOrAfter,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  livingHealer,
  meetOnTile,
  meetSix,
  poisonTracker,
  rpOnTheWay,
  settleUntil,
  spamToTheEnd,
  spawnCheckAfter,
  stallReds,
  stopWhen,
  takeOnCallChange,
  toTheDispenserAround,
  waitOffRunnerPaths,
  type PoisonTracker,
  type ReserveGoal,
  type Spam,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const FORTY_EIGHT = 7;
const SIXTY_SIX = 8;
// from the user's recording
// where the player waits for the 6s, then walks up x=45 from then to meet one the defender hasn't lured
const SIX_WAIT = tile(46, 36);
const UP_THE_LANE = 9.0;
// the player leaves the 6s then to wait for the 12s
const TO_TWELVE = 11.4;
const TWELVE_FROM = tile(45, 41);
const SPAWN_SIDE = tile(43, 43);
// The defender lures the 36s off its spawn right away, so the player leaves as for a spawn 2 ticks earlier and gets
// there as it comes (recording).
const THIRTY_SIX_LEAVE_AS = 34.8;
// how far from the spawn side the player follows a healer before the 36s's spawn
const SPAWN_LEASH = 4;
const THIRTY_WAIT = tile(43, 44);
// the 12s's foods, which kill it after the 42.0 check and by 48.0 for the 48s, its last one landing from 21.0 (code)
const TWELVE_FOODS = 8;
const TWELVE_LAST_FROM = 21.0;
// the 12s's foods before the 18s's first, then the rest after it (recording)
const TWELVE_EARLY_FOODS = 6;
// the first call's foods for the 6s, 18s and 24s, the 6s's second landing from 18.0 after the 18s's (code)
// the last click of the first call's foods, before the 30s spawns
const LAST_FIRST_CALL_CLICK = 29.4;
const FIRST_CALL_FOODS: readonly (readonly [number, number])[] = [
  [SIX, 2],
  [EIGHTEEN, 1],
  [TWENTY_FOUR, 1],
];
// how far the player goes for a healer owed food
const REACH = 4;
// the second call's foods with the ones before, by the code
const EIGHTEEN_FOODS = 2;
const TWENTY_FOUR_FOODS = 2;
const THIRTY_FOODS = 2;
// the second call's rps land at or after these times (code)
const EIGHTEEN_RP = 33.0;
const TWENTY_FOUR_RP = 42.0;
const THIRTY_RP = 51.0;
// the 30s's rp is worth a later restock, since a 30s without it takes many more foods in the last call
const THIRTY_RP_BY = 54.0;
// where the player waits out the second call's downtime and meets the 48s (recording)
const SETTLE = tile(45, 41);
// The 6s's food kills it between 60.0 and 66.0, which brings out the 8th on 66.0. The 18s or 24s can stand in for a 6s
// that wanders off.
const RESERVE_GOAL: ReserveGoal = {
  cap: 6,
  spawnOn: { [FORTY_EIGHT]: waveTick(48.0), 8: waveTick(66.0) },
  code: { [SIX]: 1, [EIGHTEEN]: 1, [TWENTY_FOUR]: 1 },
  standIn: EIGHTEEN,
};
// the call's foods extra feeds leave for the 48s (user)
const KEPT_FOR_48S = 1;
// Early extra foods only bring out the 48s on time while the 6s lives, since the 6s can take its code food any time
// before 54 to bring out the 66s (user). The healer adjusts for the 66s once it knows it can't feed the 6s in time.
const FORTY_EIGHT_GOAL: ReserveGoal = {
  ...RESERVE_GOAL,
  spawnOn: { [FORTY_EIGHT]: RESERVE_GOAL.spawnOn[FORTY_EIGHT]! },
};
// the 6s's last code food, after the 30s's rp (code: 1[54]), then extra foods for the 66s in time to restock by 60.0
const SIX_FOOD_BY = 54.6;
// the time a walk back to the settle tile takes before the 30s's rp
const SETTLE_BACK = 1.8;
// the 6s's foods in the first call (code: 2(18)), and in all
const SIX_FIRST_CALL_FOODS = 2;
const SIX_FOODS = 3;
const LATE_RESERVES_BY = 56.4;
// the latest the healer player feeds for the 8th's spawn, which leaves time for the 24s's rp
const EIGHTH_FOODS_BY = 41.4;
// how far the player goes for a code food before the 30s's rp, and until when after it for a farther one (user)
const NEAR_REACH = 8;
const FAR_RPS_BY = 52.8;
// the 4 left clicks on the dispenser once the call changes, then a stock-up (code)
const RESTOCK_TAKES = 4;
// east of the cannon, where the defender lures the 30s, 36s and 48s, and the 66s comes north of it (recording)
const SPAM_AT = tile(43, 32);
// the end the main's cape stalls for (user: 84.0 is rare)
const GOAL_END = waveTick(87.0);
const RPS = [THIRTY, THIRTY_SIX, FORTY_EIGHT];
// the foods each rp gets before the 66s's (user: at least 1)
const RP_FOODS_FIRST = 1;

/**
 * The healer's half of W9 Standard, with the code 2(18) - 8(21) - 1 - 1 // 1[54] - 0 - 1(33) - 1(42) - 2(51) - 1 - 1
 * // 4x restock // 0 - 0 - 0 - 0 - 1 - 3-4 - 5-6 - spam. The 12s's 8 foods bring out the 48s at 48.0, and the 6s's 3
 * the 66s at 66.0. After 4 takes and a stock-up on the call change, it feeds the 30s, 36s and 48s just enough and spams
 * the 66s for an 87.0 end.
 */
export default healerScript({
  id: "w9-standard-healer",
  name: "W9 Standard healer",
  role: "healer",
  waves: [9],
  codes: [
    {
      text: "W9 1x (48 66)\n2(18) 8(21) 1 1\n1[54] 0 1(33) 1(42) 2(51) 1 1\n4x left click restock\n0 0 0 0 1 3-4 5-6 spam",
      end: 87.0,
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
  yield* toTheDispenserAround(h, RPS, Infinity);
  yield* takeOnCallChange(h, secondCall, RESTOCK_TAKES);
  const spam = lastSpam(h, tracker);
  // a healer that followed the player to the dispenser, or lies on the way back, gets fed on the way
  yield* rpOnTheWay(h, spam, { to: SPAM_AT, until: Infinity });
  yield* spamToTheEnd(h, spam);
  // runners on their way to the trap pass the spam tiles north of the cannon
  yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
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

/** Feeds the first call, 2(18) - 8(21) - 1 - 1, each spawn its first food in its window. */
function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* meetSix(h, { wait: SIX_WAIT, upFrom: UP_THE_LANE, upTo: TWELVE_FROM, deadline: TO_TWELVE });
  // the 12s comes up to the player here, so the player never goes up to its spawn (user)
  // the player leaves from beside the 12s, which walks north to the trap
  const twelveAt = () => h.game.healer(TWELVE)?.position ?? h.me.position;
  const toEighteen = () => leaveForFreshSpawn(h, EIGHTEEN, 18.0, twelveAt());
  yield* feedFromTile(h, TWELVE, TWELVE_EARLY_FOODS, { at: TWELVE_FROM, deadline: toEighteen });
  yield* h.send(h.clicks.walk(SPAWN_SIDE));
  yield* feedOnceOut(h, EIGHTEEN, 1, { deadline: lastFreshSpawnClick(18.0), direct: true });
  const toTwentyFour = () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0);
  // a near 12s gets its rp before a wandering 6s, which may go off with no runner to relure it (user)
  const six = h.game.healer(SIX);
  if (six?.target === null && distanceTo(h, TWELVE) <= NEAR_REACH) {
    yield* feedTwelve(h, toTwentyFour);
  }
  // the 6s's rp lands from 18.0 (code), whenever it comes back near the trap (recording)
  yield* feedNear(h, SIX, foodsOwed(h, SIX, 2), { deadline: toTwentyFour, reach: NEAR_REACH, direct: true });
  // a 12s beside the player gets its foods first, and the 24s its food later wherever it goes (recording)
  yield* feedTwelve(h, () => (distanceTo(h, TWELVE) <= 1 ? LAST_FIRST_CALL_CLICK : toTwentyFour()));
  yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: lastFreshSpawnClick(24.0), direct: true });
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, 1), {
    deadline: LAST_FIRST_CALL_CLICK,
    reach: NEAR_REACH,
    direct: true,
  });
  // an 18s missed on its spawn gets its food when it comes near (user)
  yield* feedNear(h, EIGHTEEN, foodsOwed(h, EIGHTEEN, 1), {
    deadline: LAST_FIRST_CALL_CLICK,
    reach: REACH,
    direct: true,
  });
  yield* feedTwelve(h, LAST_FIRST_CALL_CLICK);
  yield* firstCallLeftovers(h);
}

// Waits for the 30s by its spawn, feeding the first call's owed foods to healers as they come within reach, e.g. a 6s
// that wanders back to the player (user)
function* firstCallLeftovers(h: HealerApi): ScriptSteps {
  // a 6s gone off, often out of view, leaves its first call foods to the 18s, its stand-in (user)
  const sixAway = () => (distanceTo(h, SIX) > NEAR_REACH ? Math.max(SIX_FIRST_CALL_FOODS - foodsEaten(h, SIX), 0) : 0);
  const withStandIn = ([id, foods]: readonly [number, number]): readonly [number, number] => [
    id,
    id === EIGHTEEN ? foods + sixAway() : foods,
  ];
  const owed = () =>
    FIRST_CALL_FOODS.map(withStandIn).find(
      ([id, foods]) => foodsOwed(h, id, foods) > 0 && distanceTo(h, id) <= NEAR_REACH,
    );
  while (h.time < LAST_FIRST_CALL_CLICK) {
    const next = owed();
    const tick = h.game.tick;
    if (next !== undefined) {
      const [id, foods] = next;
      yield* feedNear(h, id, foodsOwed(h, id, foods), {
        deadline: LAST_FIRST_CALL_CLICK,
        reach: NEAR_REACH,
        direct: true,
      });
    }
    if (h.game.tick === tick) {
      const waiting = sameTile(h.me.destination ?? h.me.position, THIRTY_WAIT);
      yield* waiting ? h.wait() : h.send(h.clicks.walk(THIRTY_WAIT));
    }
  }
  yield* h.send(h.clicks.walk(THIRTY_WAIT));
}

// the 12s's foods left, the last landing from 21.0, so it doesn't die before the 42.0 check (code)
function* feedTwelve(h: HealerApi, deadline: number | (() => number)): ScriptSteps {
  yield* feedOnceOut(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS - 1), { deadline, direct: true });
  if (foodsOwed(h, TWELVE, TWELVE_FOODS) === 1 && foodsOwed(h, TWELVE, TWELVE_FOODS - 1) === 0) {
    yield* landAtOrAfter(h, TWELVE_LAST_FROM);
    yield* feedOnceOut(h, TWELVE, 1, { deadline, direct: true });
  }
}

// the healer comes on the first spawn check after the one before it dies, e.g. the 48s after the 12s, but not before
// its code's time
function reserveSpawn(h: HealerApi, [healerId, before]: readonly [number, number], earliest: number): number {
  if (h.game.healersOut >= healerId) {
    return (h.game.healer(healerId)?.spawnedOn ?? 0) * TICK;
  }
  const dying = livingHealer(h, before);
  const death = dying === undefined ? h.game.tick : deathAfter(dying, 0, h.game.tick);
  return Math.max(spawnCheckAfter(death * TICK), earliest);
}

/**
 * Feeds the second call, 1[54] - 0 - 1(33) - 1(42) - 2(51) - 1 - 1: the 30s's, 36s's and 48s's first foods in their
 * windows, the 6s's that kills it in time for the 66s, and the rps at or after their times. Returns the call.
 */
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, tracker: PoisonTracker): ScriptSteps<PoisonFood> {
  const call = yield* feedGuessingCall(h, [THIRTY, 30.0], firstCall);
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, THIRTY_SIX_LEAVE_AS);
  // a first call food missed is no rp, so it doesn't wait for the rp times (user)
  for (const [id, foods] of FIRST_CALL_FOODS) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: toThirtySix, reach: NEAR_REACH, direct: true });
  }
  yield* landAtOrAfter(h, EIGHTEEN_RP);
  const near = { deadline: toThirtySix, tracker, reach: NEAR_REACH };
  // a 6s that missed its 2nd food in the first call can't die by 66.0 on its food at 54 alone
  yield* feedCodeFoods(h, RESERVE_GOAL, [SIX, SIX_FIRST_CALL_FOODS], near);
  yield* sixOnTime(h, tracker, toThirtySix);
  // the 18s's food can wait for later chances, unlike the 36s's spawn, so the player doesn't follow it off (user)
  const offTheSpawn = () => chebyshev(h.me.position, SPAWN_SIDE) > SPAWN_LEASH;
  yield* stopWhen(offTheSpawn, feedCodeFoods(h, RESERVE_GOAL, [EIGHTEEN, EIGHTEEN_FOODS], { ...near, reach: REACH }));
  // the later code foods of the call, the 48s's included, which extra foods leave in the inventory (user)
  const owedLater = () => KEPT_FOR_48S + foodsOwed(h, THIRTY_SIX, 1) + foodsOwed(h, TWENTY_FOUR, TWENTY_FOUR_FOODS);
  const lastFood = () => h.me.count(call) <= owedLater();
  const early = () => (isLiving(h, SIX) ? FORTY_EIGHT_GOAL : RESERVE_GOAL);
  yield* stopWhen(lastFood, bringOutReserves(h, early(), toThirtySix, tracker));
  yield* h.send(h.clicks.walk(SPAWN_SIDE));
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: lastFreshSpawnClick(36.0), direct: true });
  yield* stopWhen(lastFood, bringOutReserves(h, early(), EIGHTH_FOODS_BY, tracker));
  yield* feedCodeFoods(h, RESERVE_GOAL, [EIGHTEEN, EIGHTEEN_FOODS], { ...near, deadline: EIGHTH_FOODS_BY });
  yield* feedCodeFoods(h, RESERVE_GOAL, [SIX, SIX_FIRST_CALL_FOODS], { ...near, deadline: EIGHTH_FOODS_BY });
  yield* sixOnTime(h, tracker, EIGHTH_FOODS_BY);
  yield* settleUntil(h, [SETTLE, TWENTY_FOUR], TWENTY_FOUR_RP);
  const fortyEight = () => reserveSpawn(h, [FORTY_EIGHT, TWELVE], 48.0);
  const toFortyEight = () => leaveForFreshSpawn(h, FORTY_EIGHT, fortyEight());
  yield* feedCodeFoods(h, RESERVE_GOAL, [TWENTY_FOUR, TWENTY_FOUR_FOODS], { ...near, deadline: toFortyEight });
  // a 36s missed in its window still gets its food before the 48s
  yield* feedNear(h, THIRTY_SIX, foodsOwed(h, THIRTY_SIX, 1), { deadline: toFortyEight, reach: REACH, direct: true });
  yield* h.send(h.clicks.walk(SETTLE));
  const firstBy = () => lastFreshSpawnClick(fortyEight());
  yield* meetOnTile(h, FORTY_EIGHT, 1, { at: SETTLE, firstBy, deadline: () => firstBy() + TICK });
  yield* sixOnTime(h, tracker, THIRTY_RP - SETTLE_BACK);
  yield* settleUntil(h, [SETTLE, THIRTY], THIRTY_RP);
  yield* feedOnceOut(h, THIRTY, foodsOwed(h, THIRTY, THIRTY_FOODS), { deadline: THIRTY_RP_BY, direct: true });
  yield* feedCodeFoods(h, RESERVE_GOAL, [SIX, SIX_FOODS], { deadline: SIX_FOOD_BY, tracker, reach: Infinity });
  yield* bringOutReserves(h, RESERVE_GOAL, LATE_RESERVES_BY, tracker);
  for (const code of [
    [EIGHTEEN, EIGHTEEN_FOODS],
    [TWENTY_FOUR, TWENTY_FOUR_FOODS],
  ] as const) {
    yield* feedCodeFoods(h, RESERVE_GOAL, code, { deadline: FAR_RPS_BY, tracker, reach: Infinity });
  }
  return call;
}

// Feeds the near 6s its owed code foods once they bring out the 66s exactly on time, since it can take them any time
// before 54 (user). The last chance after the 30s's rp takes them if they only bring it closer.
function* sixOnTime(h: HealerApi, tracker: PoisonTracker, deadline: number | (() => number)): ScriptSteps {
  const owed = foodsOwed(h, SIX, SIX_FOODS);
  const onTime = () => checksOff(h, RESERVE_GOAL, new Map([[SIX, owed]]), tracker) === 0;
  if (owed > 0 && distanceTo(h, SIX) <= NEAR_REACH && onTime()) {
    yield* feedNear(h, SIX, owed, { deadline, reach: NEAR_REACH, direct: true });
  }
}

// The last call's spam east of the cannon. The rps lured there get their first foods before the 66s, which takes the
// reds during the main's cape north of the cannon, then the rest (user).
function lastSpam(h: HealerApi, tracker: PoisonTracker): Spam {
  // healers out of view at the dispenser count by their last sighting
  const before = new Map(Array.from({ length: SIXTY_SIX }, (_, i) => [i + 1, foodsEaten(h, i + 1)]));
  const fedThisCall = (id: number) => foodsEaten(h, id) - (before.get(id) ?? 0);
  return {
    tracker,
    eggDamage: stallReds(h),
    goal: GOAL_END,
    // the 66s is the last reserve
    lastCheck: 0,
    at: SPAM_AT,
    // a fresh 66s can take 15 foods in a row
    mostFoods: 16,
    // the last runners pass north of the cannon on their way to the trap, where the 66s stops
    aroundRunners: true,
    group: ({ id }) => (id === SIXTY_SIX ? 2 : fedThisCall(id) < RP_FOODS_FIRST ? 1 : 3),
  };
}
