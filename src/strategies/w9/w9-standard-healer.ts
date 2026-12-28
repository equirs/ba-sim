import { healerScript, tile, type HealerApi, type HealerView, type PoisonFood, type ScriptSteps } from "ba-sim";
import { sameTile, TICK, waveTick, eachTick } from "ba-sim/utils/basics";
import {
  bringOutReserves,
  destroyOnTheWayBack,
  feedCodeFoods,
  feedFromTile,
  feedGuessingCall,
  feedNear,
  feedOnceOut,
  foodsOwed,
  headForSpawn,
  landAtOrAfter,
  meetOnTile,
  meetSix,
  rpOnTheWay,
  rpsOnTheWayBack,
  settleUntil,
  spamToTheEnd,
  stockFirstCall,
  takeOnCallChange,
  toTheDispenserAround,
  type ReserveGoal,
  type Spam,
  type WayBack,
  poisonUnfed,
} from "ba-sim/utils/healer";
import { waitOffRunnerPaths } from "ba-sim/utils/movement";
import {
  distanceTo,
  foodsEaten,
  isLiving,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  nextHealerSpawnTick,
  poisonTracker,
  type PoisonTracker,
  likelyTarget,
  expectFood,
} from "ba-sim/utils/penance";
import { callMoreTime } from "ba-sim/utils/wave-end";
import { checksOff, stallReds, W9_STANDARD_FOODS } from "ba-sim/presets";
import { AWAIT_SPAWN, SPAWN_MEET, THIRTY_WAIT } from "ba-sim/tiles";

/**
 * 2(18) - 8(21) - 1 - 1 // 1[54] - 0 - 1(36) - 1(42) - 2(51) - 1 - 1 // 4x restock // 0 - 0 - 0 - 0 - 1 - 3-4 - 5-6 -
 * spam. 87.0 end.
 * 8 on the 12s brings out the 48s at 48.0, 3 on the 6s brings out the 66s at 66.0. After the restock, just enough on
 * the 30s, 36s and 48s, then spam the 66s.
 */
export default healerScript({
  id: "w9-standard-healer",
  name: "Standard healer",
  role: "healer",
  waves: [9],
  formats: ["DuoAtt"],
  codes: [
    {
      text: "W9 1x (48 66)\n2(18) 8(21) 1 1\n1[54] 0 1(36) 1(42) 2(51) 1 1\n4x left click restock\n0 0 0 0 1 3-4 5-6 spam",
      end: 87.0,
    },
  ],
  *run(h) {
    expectFood(h, W9_STANDARD_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker));
  },
});

const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR, THIRTY, THIRTY_SIX, FORTY_EIGHT, SIXTY_SIX] = [1, 2, 3, 4, 5, 6, 7, 8];
// take 4 times once the call changes, then stock
const RESTOCK_TAKES = 4;
// east of the cannon, def lures the 30s, 36s and 48s here. 66s goes to the north side
const SPAM_AT = tile(43, 32);
// how far to go for a healer on the way there, and for one that still needs an rp, e.g. west of the cannon
const ON_THE_WAY = 3;
const RP_REACH = 6;
const RP_FOODS = 2;
const RPS = [THIRTY, THIRTY_SIX, FORTY_EIGHT];

function* play(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  // 1x: take 5 of the call and stock for a total of 12
  const firstCall = yield* stockFirstCall(h, 1);
  yield* feedFirstCall(h);
  const secondCall = yield* feedSecondCall(h, firstCall, tracker);
  yield* destroyOnTheWayBack(h, secondCall, toTheDispenserAround(h, RPS, Infinity));
  yield* takeOnCallChange(h, secondCall, RESTOCK_TAKES);
  const spam = lastSpam(h, tracker);
  // feed any healer that followed you to the dispenser, or that's on the way back
  const reach = ({ foodsEaten }: HealerView) => (foodsEaten < RP_FOODS ? RP_REACH : ON_THE_WAY);
  yield* rpOnTheWay(h, spam, { to: SPAM_AT, until: Infinity, reach });
  yield* eachTick(callMoreTime(h, spam), spamToTheEnd(h, spam));
  // runners going to trap pass the spam tiles north of the cannon
  yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
}

// leave the 6s to wait for the 12s
const TO_TWELVE = 11.4;
// 12s's foods before the 18s's first, finish the rest after
const TWELVE_EARLY_FOODS = 6;
// last click for first call foods, before the 30s spawns
const LAST_FIRST_CALL_CLICK = 29.4;
// how far to go for a healer that still needs food
const REACH = 4;
// how far to go for a code food before the 30s's rp, and when to stop going further out after it
const NEAR_REACH = 8;

/** First call, 2(18) - 8(21) - 1 - 1, first foods land in their windows. */
function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* meetSix(h, TO_TWELVE);
  // 12s comes to you here, don't go up to its spawn. leave from beside it, it walks north to trap
  const twelveAt = () => h.game.healer(TWELVE)?.position ?? h.me.position;
  const toEighteen = () => leaveForFreshSpawn(h, EIGHTEEN, 18.0, twelveAt());
  yield* feedFromTile(h, TWELVE, TWELVE_EARLY_FOODS, { at: SPAWN_MEET, deadline: toEighteen });
  yield* headForSpawn(h, EIGHTEEN, AWAIT_SPAWN);
  yield* feedOnceOut(h, EIGHTEEN, 1, { deadline: lastFreshSpawnClick(18.0), direct: true });
  const toTwentyFour = () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0);
  // if the 12s is close, rp it before a wandering 6s
  const six = h.game.healer(SIX);
  if (six !== undefined && likelyTarget(h, six) === null && distanceTo(h, TWELVE) <= NEAR_REACH) {
    yield* feedTwelve(h, toTwentyFour);
  }
  // 6s's rp lands from 18.0, whenever it comes back near trap
  yield* feedNear(h, SIX, foodsOwed(h, SIX, 2), { deadline: toTwentyFour, reach: NEAR_REACH, direct: true });
  // finish the 12s first if it's beside you, 24s can get its food later wherever it goes
  yield* feedTwelve(h, () => (distanceTo(h, TWELVE) <= 1 ? LAST_FIRST_CALL_CLICK : toTwentyFour()));
  yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: lastFreshSpawnClick(24.0), direct: true });
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, 1), {
    deadline: LAST_FIRST_CALL_CLICK,
    reach: NEAR_REACH,
    direct: true,
  });
  // if you missed the 18s on its spawn, feed it when it comes close
  yield* feedNear(h, EIGHTEEN, foodsOwed(h, EIGHTEEN, 1), {
    deadline: LAST_FIRST_CALL_CLICK,
    reach: REACH,
    direct: true,
  });
  yield* feedTwelve(h, LAST_FIRST_CALL_CLICK);
  yield* firstCallLeftovers(h);
}

// kills the 12s after the 42.0 check and by 48.0 to bring out the 48s, last one lands from 21.0
const TWELVE_FOODS = 8;
const TWELVE_LAST_FROM = 21.0;

function* feedTwelve(h: HealerApi, deadline: number | (() => number)): ScriptSteps {
  yield* feedOnceOut(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS - 1), { deadline, direct: true });
  if (foodsOwed(h, TWELVE, TWELVE_FOODS) === 1 && foodsOwed(h, TWELVE, TWELVE_FOODS - 1) === 0) {
    yield* landAtOrAfter(h, TWELVE_LAST_FROM, TWELVE);
    yield* feedOnceOut(h, TWELVE, 1, { deadline, direct: true });
  }
}

// first call foods for the 6s, 18s and 24s. 6s's second lands from 18.0, after the 18s's
const FIRST_CALL_FOODS: readonly (readonly [number, number])[] = [
  [SIX, 2],
  [EIGHTEEN, 1],
  [TWENTY_FOUR, 1],
];
// 6s's first call foods, 2(18), and its total
const SIX_FIRST_CALL_FOODS = 2;

// Wait for the 30s by its spawn. Feed anyone who still needs first call food if they come in reach, e.g. a 6s that
// wanders back.
function* firstCallLeftovers(h: HealerApi): ScriptSteps {
  // if the 6s is gone, give its first call foods to the 18s instead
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
      yield* waiting ? h.wait() : h.startWalking(THIRTY_WAIT);
    }
  }
  yield* h.startWalking(THIRTY_WAIT);
}

// Def lures the 36s off its spawn right away, so leave as if it spawned 2 ticks earlier to get there as it comes.
const THIRTY_SIX_LEAVE_AS = 34.8;
// second call foods, including the ones before
const EIGHTEEN_FOODS = 2;
const TWENTY_FOUR_FOODS = 2;
const THIRTY_FOODS = 2;
// total foods by the end of second call, for leftover rps
const FOODS_BESIDES_THIRTY = { [EIGHTEEN]: EIGHTEEN_FOODS, [TWENTY_FOUR]: TWENTY_FOUR_FOODS, [THIRTY_SIX]: 2 };
const SECOND_CALL_FOODS = { ...FOODS_BESIDES_THIRTY, [THIRTY]: THIRTY_FOODS };
// Second call rps land at or after these. 18s waits until the 36s is fed so it still dies before 87.0, 6s's make-up
// foods can land from 33.0.
const RPS_FROM = 33.0;
const TWENTY_FOUR_RP = 42.0;
const THIRTY_RP = 51.0;
// worth restocking late for the 30s's rp, without it the 30s takes a lot more food in last call
const THIRTY_RP_BY = 54.0;
// 6s's food kills it between 60.0 and 66.0 to bring out the 8th on 66.0. If it wanders off, use the 18s or 24s instead.
const RESERVE_GOAL: ReserveGoal = {
  spawnOn: { [FORTY_EIGHT]: waveTick(48.0), 8: waveTick(66.0) },
  code: { [SIX]: 1, [EIGHTEEN]: 1, [TWENTY_FOUR]: 1 },
  standIn: EIGHTEEN,
};
// save this many for the 48s
const KEPT_FOR_48S = 1;
// don't wait for a 48s past this, it comes with the next call
const FORTY_EIGHT_BY = 54.0;
// Extra foods early on only bring out the 48s on time while the 6s is alive, since the 6s can take its food any time
// before 54. Adjust for the 66s once you know you can't feed the 6s in time.
const FORTY_EIGHT_GOAL: ReserveGoal = {
  ...RESERVE_GOAL,
  spawnOn: { [FORTY_EIGHT]: RESERVE_GOAL.spawnOn[FORTY_EIGHT]! },
  // if the 48s is later than 54.0, feed it next call
  mostOff: 1,
};
// 6s's last food after the 30s's rp, 1[54], then any extra for the 66s, in time to restock by 60.0
const SIX_FOOD_BY = 54.6;
// how long it takes to walk back to the settle tile before the 30s's rp
const SETTLE_BACK = 1.8;
const SIX_FOODS = 3;
const LATE_RESERVES_BY = 56.4;
// be at the dispenser before the call changes
const RESTOCK_BY = 60.0;
// latest food for the 8th's spawn, leaves time for the 24s's rp
const EIGHTH_FOODS_BY = 41.4;
const FAR_RPS_BY = 52.8;

/**
 * Second call, 1[54] - 0 - 1(36) - 1(42) - 2(51) - 1 - 1. First foods on the 30s, 36s and 48s land in their windows,
 * 6s's kills it in time for the 66s, rps at or after their times. Returns the call.
 */
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, tracker: PoisonTracker): ScriptSteps<PoisonFood> {
  const call = yield* feedGuessingCall(h, firstCall, { healerId: THIRTY, spawnTime: 30.0 });
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, THIRTY_SIX_LEAVE_AS);
  // if you missed the 30s's window, it'd go without poison until its rp
  yield* poisonUnfed(h, THIRTY, toThirtySix);
  // missed first call foods don't have to wait for the rp times
  for (const [id, foods] of FIRST_CALL_FOODS) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: toThirtySix, reach: NEAR_REACH, direct: true });
  }
  yield* landAtOrAfter(h, RPS_FROM, SIX);
  const near = { deadline: toThirtySix, tracker, reach: NEAR_REACH };
  // if the 6s missed its 2nd first call food, one at 54 isn't enough for a 66.0 spawn
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...near, healerId: SIX, foods: SIX_FIRST_CALL_FOODS });
  yield* sixOnTime(h, tracker, toThirtySix);
  // later code foods to save (including the 48s's) when feeding extras
  const owedLater = () => KEPT_FOR_48S + foodsOwed(h, THIRTY_SIX, 1) + foodsOwed(h, TWENTY_FOUR, TWENTY_FOUR_FOODS);
  const early = () => ({ ...(isLiving(h, SIX) ? FORTY_EIGHT_GOAL : RESERVE_GOAL), kept: owedLater });
  yield* bringOutReserves(h, early(), toThirtySix, tracker);
  yield* headForSpawn(h, THIRTY_SIX, AWAIT_SPAWN);
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: lastFreshSpawnClick(36.0), direct: true });
  yield* poisonUnfed(h, THIRTY, EIGHTH_FOODS_BY);
  yield* bringOutReserves(h, early(), EIGHTH_FOODS_BY, tracker);
  const forEighth = { ...near, deadline: EIGHTH_FOODS_BY };
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...forEighth, healerId: EIGHTEEN, foods: EIGHTEEN_FOODS });
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...forEighth, healerId: SIX, foods: SIX_FIRST_CALL_FOODS });
  yield* sixOnTime(h, tracker, EIGHTH_FOODS_BY);
  yield* settleUntil(h, TWENTY_FOUR_RP, { at: SPAWN_MEET, healerId: TWENTY_FOUR });
  const fortyEight = () => fortyEightSpawn(h, tracker);
  const leftovers: WayBack = { by: RESTOCK_BY, fits: (id, foods) => bringsOnTime(h, tracker, [id, foods]) };
  const toFortyEight = () => leaveForFreshSpawn(h, FORTY_EIGHT, fortyEight());
  yield* feedCodeFoods(h, RESERVE_GOAL, {
    ...near,
    healerId: TWENTY_FOUR,
    foods: TWENTY_FOUR_FOODS,
    deadline: toFortyEight,
  });
  // if you missed the 36s's window, still feed it before the 48s
  yield* feedNear(h, THIRTY_SIX, foodsOwed(h, THIRTY_SIX, 1), { deadline: toFortyEight, reach: REACH, direct: true });
  if (fortyEight() <= FORTY_EIGHT_BY) {
    yield* h.startWalking(SPAWN_MEET);
    const firstBy = () => lastFreshSpawnClick(fortyEight());
    yield* meetOnTile(h, FORTY_EIGHT, 1, { at: SPAWN_MEET, firstBy, deadline: () => firstBy() + TICK });
  } else {
    // give its food to the others, except the 30s, its rp has its own time
    yield* rpsOnTheWayBack(h, FOODS_BESIDES_THIRTY, leftovers);
  }
  yield* sixOnTime(h, tracker, THIRTY_RP - SETTLE_BACK);
  yield* settleUntil(h, THIRTY_RP, { at: SPAWN_MEET, healerId: THIRTY });
  yield* feedOnceOut(h, THIRTY, foodsOwed(h, THIRTY, THIRTY_FOODS), { deadline: THIRTY_RP_BY, direct: true });
  yield* feedCodeFoods(h, RESERVE_GOAL, {
    healerId: SIX,
    foods: SIX_FOODS,
    deadline: SIX_FOOD_BY,
    tracker,
    reach: Infinity,
  });
  yield* bringOutReserves(h, RESERVE_GOAL, LATE_RESERVES_BY, tracker);
  const far = { deadline: FAR_RPS_BY, tracker, reach: Infinity };
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...far, healerId: EIGHTEEN, foods: EIGHTEEN_FOODS });
  yield* feedCodeFoods(h, RESERVE_GOAL, { ...far, healerId: TWENTY_FOUR, foods: TWENTY_FOUR_FOODS });
  yield* rpsOnTheWayBack(h, SECOND_CALL_FOODS, leftovers);
  return call;
}

// Feed the 6s once it would bring out the 66s exactly on time, any time before 54 works. On the last chance after the
// 30s's rp, feed it even if that only gets closer.
function* sixOnTime(h: HealerApi, tracker: PoisonTracker, deadline: number | (() => number)): ScriptSteps {
  const owed = foodsOwed(h, SIX, SIX_FOODS);
  const onTime = () => checksOff(h, RESERVE_GOAL, new Map([[SIX, owed]]), tracker) === 0;
  if (owed > 0 && distanceTo(h, SIX) <= NEAR_REACH && onTime()) {
    yield* feedNear(h, SIX, owed, { deadline, reach: NEAR_REACH, direct: true });
  }
}

// when the 48s will spawn going by poison so far, not before its usual time
function fortyEightSpawn(h: HealerApi, tracker: PoisonTracker): number {
  if (h.game.healersOut >= FORTY_EIGHT) {
    return (h.game.healer(FORTY_EIGHT)?.spawnedOn ?? 0) * TICK;
  }
  return Math.max(nextHealerSpawnTick(h, tracker) * TICK, 48.0);
}

// whether these foods keep the reserves at least as early as without them
function bringsOnTime(h: HealerApi, tracker: PoisonTracker, foods: readonly [number, number]): boolean {
  return checksOff(h, RESERVE_GOAL, new Map([foods]), tracker) <= checksOff(h, RESERVE_GOAL, new Map(), tracker);
}

// main's cape stalls for this end (84.0 is rare)
const GOAL_END = waveTick(87.0);
// how many foods each rp gets before the 66s (at least 1)
const RP_FOODS_FIRST = 1;

// Last call spam east of the cannon. Give the rps there their first foods before the 66s, it takes reds north of the
// cannon during main's cape. Then finish the rest.
function lastSpam(h: HealerApi, tracker: PoisonTracker): Spam {
  // you can't see healers from the dispenser, so go by the last time you saw them
  const before = new Map(Array.from({ length: SIXTY_SIX }, (_, i) => [i + 1, foodsEaten(h, i + 1)]));
  const fedThisCall = (id: number) => foodsEaten(h, id) - (before.get(id) ?? 0);
  return {
    tracker,
    eggDamage: stallReds(h),
    goalTick: GOAL_END,
    // 66s is the last reserve
    lastCheckTick: 0,
    at: SPAM_AT,
    // a fresh 66s can take 15 foods in a row
    mostFoods: 16,
    // last runners pass north of the cannon, right where the 66s stops
    aroundRunners: true,
    group: ({ id }) => (id === SIXTY_SIX ? 2 : fedThisCall(id) < RP_FOODS_FIRST ? 1 : 3),
  };
}
