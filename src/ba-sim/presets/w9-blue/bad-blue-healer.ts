import type { HealerApi, HealerView, PoisonFood, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { HEALER_DISPENSER } from "../../tiles";
import { feedNear, feedOnceOut, foodsOwed, healerNear, landAtOrAfter } from "../../utils/healer/code-feeding";
import { deadlinePassed, deadlineTime, type Deadline } from "../../utils/healer/healers";
import { lastFreshSpawnClick, leaveForFreshSpawn } from "../../utils/penance/spawn-timing";
import { stepOffRunnerPaths } from "../../utils/movement/moving";
import { spamEnd, spamToTheEnd, type Spam } from "../../utils/healer/natural-ends";
import { rpOnTheWay } from "../../utils/healer/rp-on-the-way";
import { callMoreTime } from "../../utils/wave-end/more-time";
import { eachTick } from "../../utils/basics/each-tick";
import { typedTime } from "../../utils/wave-end/wave-end";
import { deathTick, regenOn, type PoisonTracker } from "../../utils/penance/poison";
import { restockStep, seenOnTheWay, takeOnCallChange } from "../../utils/healer/restocking";
import { TICK, waveTick } from "../../core/time";
import { livingHealer } from "../../utils/penance/last-seen";
import { followsMe } from "../../utils/penance/healer-targets";
import { redsComing, stallReds } from "./stall-reds";
import { earlyEighthCall, eighthKill, killForEighth, spamHidingFromEighth, spawnCheckFrom } from "./eighth-spawn";
import { SECOND_CALL_CHANGE } from "../../mechanics";
import { likelyTarget } from "../../utils/penance/target-guesses";

/** 18s and 24s total foods by the end of second call, depends on the first call's code. */
export interface BadBlueFoods {
  readonly eighteen: number;
  readonly twentyFour: number;
}

/**
 * Wave 9 bad blue. 2 on the 12s so it dies before 66.0 and brings out the 8th, 1 each on the 18s, 30s, 36s and 42s, 1
 * on the 24s if there's enough. If the 12s is still short, rp it on the way to the dispenser (see `killForEighth`).
 * Wait at the dispenser for the call change, take 4 times and stock. Spam everything at the east cannon from the
 * crevice, including the 8th, for an 84.0 end.
 */
export function* playBadBlue(h: HealerApi, tracker: PoisonTracker, foods: BadBlueFoods): ScriptSteps {
  h.note("bad blue");
  yield* eachTick(earlyEighthCall(h), feedAndSpam(h, tracker, foods));
}

// how often to rethink the spam's end, e.g. as the 8th walks up
const RECHECK_EVERY = 5;

// spare ticks for walking around the cannon, destroying food etc
const SPARE_TICKS = 3;
// be at the dispenser by now for the call change, then take 4 times
const DISPENSER_BY = waveTick(SECOND_CALL_CHANGE) - SPARE_TICKS;

// crevice se of the cannon, out of the 66s's los. healers at the cannon gather here
const CREVICE = tile(42, 30);

function* feedAndSpam(h: HealerApi, tracker: PoisonTracker, foods: BadBlueFoods): ScriptSteps {
  const second = yield* feedBadSecondCall(h, tracker, foods);
  // on the way, after the 24s's rp, feed the 12s (or 18s) to bring out the 8th
  yield* killForEighth(h, tracker, second, DISPENSER_BY);
  yield* restockOnCallChange(h, second, twelveNeeds(h, tracker));
  const spam = cannonSpam(h, tracker);
  const aim = () => h.game.tick % RECHECK_EVERY === 0 && aimForSoonestEnd(h, spam);
  // feed any healer that followed you to the dispenser, or that's on the way back
  aimForSoonestEnd(h, spam);
  yield* eachTick(aim, rpOnTheWay(h, spam, { to: CREVICE, until: Infinity }));
  const callTime = callMoreTime(h, spam);
  const spamming = () => eachTick(callTime, eachTick(aim, spamToTheEnd(h, spam)));
  yield* spamHidingFromEighth(h, tracker, CREVICE, spamming);
}

const [TWELVE, EIGHTEEN, TWENTY_FOUR, THIRTY, THIRTY_SIX, FORTY_TWO] = [2, 3, 4, 5, 6, 7];
// second call rps land at or after these
const TWELVE_RP = 33.0;
const EIGHTEEN_RP = 36.0;
// must leave for the restock by now
const LEAVE_BY = 49.2;
const FAR_REACH = 8;
const RPS = [THIRTY, THIRTY_SIX, FORTY_TWO];

/** Second call, returns the food. Goes by what each healer already ate, so you can switch to this partway. */
function* feedBadSecondCall(h: HealerApi, tracker: PoisonTracker, foods: BadBlueFoods): ScriptSteps<PoisonFood> {
  const call = yield* h.hearCall();
  yield* feedOnceOut(h, THIRTY, foodsOwed(h, THIRTY, 1), { deadline: lastFreshSpawnClick(30.0) + TICK });
  yield* landAtOrAfter(h, TWELVE_RP);
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0);
  // 12s's total so far: 1 from first call plus the first rp. the second rp lands from 36.0
  yield* feedNear(h, TWELVE, foodsOwed(h, TWELVE, 2), { deadline: toThirtySix, reach: FAR_REACH });
  yield* feedOnceOut(h, THIRTY_SIX, foodsOwed(h, THIRTY_SIX, 1), { deadline: lastFreshSpawnClick(36.0) });
  yield* landAtOrAfter(h, EIGHTEEN_RP);
  const toFortyTwo = () => leaveForFreshSpawn(h, FORTY_TWO, 42.0);
  yield* feedNear(h, EIGHTEEN, foodsOwed(h, EIGHTEEN, foods.eighteen), { deadline: toFortyTwo, reach: FAR_REACH });
  const needs = twelveNeeds(h, tracker);
  // go get the 12s for its rps before the 42s spawns, or after if you have to
  yield* rpTwelve(h, call, needs, toFortyTwo);
  yield* feedOnceOut(h, FORTY_TWO, foodsOwed(h, FORTY_TWO, 1), { deadline: LEAVE_BY });
  yield* rpTwelve(h, call, needs, LEAVE_BY);
  // if you're low on food, the 8th's spawn comes before the 24s's rp
  const forEighth = eighthKill(h, tracker, call, DISPENSER_BY)?.foods ?? 0;
  if (h.me.count(call) > foodsLeftToFeed(h) + forEighth) {
    const twentyFour = foodsOwed(h, TWENTY_FOUR, foods.twentyFour);
    yield* feedNear(h, TWENTY_FOUR, twentyFour, { deadline: LEAVE_BY, reach: FAR_REACH });
  }
  for (const id of [...RPS, EIGHTEEN, TWELVE]) {
    const owed = id === EIGHTEEN ? foods.eighteen : id === TWELVE ? 3 : 1;
    yield* feedNear(h, id, foodsOwed(h, id, owed), { deadline: LEAVE_BY, reach: FAR_REACH });
  }
  return call;
}

/** What the 12s needs to bring out the 8th: whether it'll die before 66.0, and whether to feed it now. */
interface TwelveNeeds {
  readonly dies: (twelve: HealerView) => boolean;
  /**
   * Whether to feed it now. Later foods do more damage, so only if 1 now kills it, or if 1 a few ticks later wouldn't
   * be enough either.
   */
  readonly foodNow: (twelve: HealerView) => boolean;
}

// how many ticks later to compare against
const LATER = 5;

// 12s must die before this check to bring out the 8th
const EIGHTH_SPAWN = 66.0;

function twelveNeeds(h: HealerApi, tracker: PoisonTracker): TwelveNeeds {
  const by = spawnCheckFrom(h, EIGHTH_SPAWN) - 1;
  const diesBy = (healer: HealerView, fedOn: readonly number[]) => {
    tracker.update(h.game.tick, h.game.healers);
    const estimate = tracker.estimate(healer);
    return deathTick(estimate, h.game.tick, (tick) => regenOn(healer, tick), fedOn) <= by;
  };
  const tick = () => h.game.tick;
  return {
    dies: (twelve) => diesBy(twelve, []),
    foodNow: (twelve) => diesBy(twelve, [tick() + 1]) || !diesBy(twelve, [tick() + LATER]),
  };
}

// 12s's first second call rp must land by now, before its poison drops to 2s
const TWELVE_FIRST_RP_BY = 45.0;

/**
 * Rp the 12s by 45.0, go to it if it's out of reach. From 36.0, keep feeding while it's nearby until it'll die before
 * 66.0.
 */
function* rpTwelve(h: HealerApi, call: PoisonFood, needs: TwelveNeeds, deadline: Deadline): ScriptSteps {
  for (;;) {
    const twelve = livingTwelve(h);
    const firstRp = foodsOwed(h, TWELVE, 2) > 0;
    const by = firstRp ? Math.min(deadlineTime(deadline), TWELVE_FIRST_RP_BY) : deadline;
    const near = healerNear(h, TWELVE, FAR_REACH);
    // only go get the 12s for its first rp
    const done = !firstRp && (!near || needs.dies(twelve!));
    if (twelve === undefined || h.me.count(call) === 0 || deadlinePassed(h, by) || done) {
      return;
    }
    const tick = h.game.tick;
    if (!near) {
      yield* stepOffRunnerPaths(h, twelve.position, { plan: true });
    } else if (twelveFeedNow(h, twelve, needs)) {
      yield* feedNear(h, TWELVE, 1, { deadline: by, reach: FAR_REACH });
    }
    // feed didn't start, so nothing used up the tick
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

function livingTwelve(h: HealerApi): HealerView | undefined {
  return livingHealer(h, TWELVE);
}

// 12s's second rp lands at or after this
const TWELVE_SECOND_RP_FROM = 36.0;

// 12s needs its first rp, or it's past 36.0 and it needs another to bring out the 8th
function twelveFeedNow(h: HealerApi, twelve: HealerView, needs: TwelveNeeds): boolean {
  return foodsOwed(h, TWELVE, 2) > 0 || (landsFrom(h, TWELVE_SECOND_RP_FROM) && needs.foodNow(twelve));
}

// a food lands a tick after you click it
function landsFrom(h: HealerApi, seconds: number): boolean {
  return h.time + TICK >= seconds - TICK / 2;
}

// second call foods still needed on the 30s, 36s and 42s
function foodsLeftToFeed(h: HealerApi): number {
  return RPS.reduce((sum, id) => sum + foodsOwed(h, id, 1), 0);
}

// 4x left click once the call changes, then stock
const RESTOCK_TAKES = 4;

/**
 * Go to the dispenser, destroy everything. Once the call changes, take 4 times and stock. Leaves 20 of the call and a
 * few of each in case it changes again.
 */
function* restockOnCallChange(h: HealerApi, second: PoisonFood, needs: TwelveNeeds): ScriptSteps {
  yield* toTheDispenser(h, second, needs);
  yield* takeOnCallChange(h, second, RESTOCK_TAKES);
}

const ON_THE_WAY = 4;

/**
 * Go to the dispenser, stay off runner paths. If a 30s, 36s or 42s without a target can see you, go around, otherwise
 * it might relure on you and get lost by the dispenser.
 */
function* toTheDispenser(h: HealerApi, second: PoisonFood, needs: TwelveNeeds): ScriptSteps {
  let around = false;
  while (chebyshev(h.me.position, HEALER_DISPENSER) > 1 || h.me.destination !== null) {
    around ||= seenOnTheWay(h, (healer) => RPS.includes(healer.id) && likelyTarget(h, healer) === null);
    if (comingToMe(h).length > 0 && sprayTime(h)) {
      yield* loseAggro(h);
      continue;
    }
    yield* twelveOnTheWay(h, second, needs)
      ? feedNear(h, TWELVE, 1, { deadline: Infinity, reach: ON_THE_WAY })
      : stepOffRunnerPaths(h, around ? restockStep(h) : HEALER_DISPENSER, { plan: true });
  }
}

// healers on you that can actually reach you, nearest first. some are stuck behind a wall, e.g. in the pocket
function comingToMe(h: HealerApi): HealerView[] {
  const coming = (healer: HealerView) => !sameTile(healer.nextPosition, healer.position);
  const distance = (healer: HealerView) => chebyshev(healer.position, h.me.position);
  return h.game.healers
    .filter((healer) => !healer.dying && !healer.zombie && followsMe(h, healer) && coming(healer))
    .sort((a, b) => distance(a) - distance(b));
}

// southmost row where a healer that sprays you can still relure on runners by trap
const SPRAYED_FROM_Y = 26;

// whether you have time to stop and get sprayed, and still make the dispenser by the call change
function sprayTime(h: HealerApi): boolean {
  const ticks = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2) + SPARE_TICKS;
  return h.me.position.y >= SPRAYED_FROM_Y && h.time + ticks * TICK <= SECOND_CALL_CHANGE;
}

/**
 * If there's time, let healers on you spray you near trap. They'll relure on a teammate there instead of following you
 * to the dispenser.
 */
function* loseAggro(h: HealerApi): ScriptSteps {
  h.note("meets a healer for its spray");
  for (;;) {
    const [nearest] = comingToMe(h);
    if (nearest === undefined || !sprayTime(h)) {
      return;
    }
    // it's beside you, so it sprays on its next turn. stand still
    yield* chebyshev(nearest.position, h.me.position) <= 1
      ? h.send(h.clicks.walk(h.me.position))
      : stepOffRunnerPaths(h, nearest.position, { plan: true });
  }
}

// whether to feed the 12s on the way because it's still short for the 8th
function twelveOnTheWay(h: HealerApi, second: PoisonFood, needs: TwelveNeeds): boolean {
  const twelve = livingTwelve(h);
  const short = twelve !== undefined && !needs.dies(twelve) && needs.foodNow(twelve);
  return short && h.me.count(second) > 0 && healerNear(h, TWELVE, ON_THE_WAY);
}

// end to aim for if the 8th is out at 66.0
const GOAL_END = waveTick(84.0);

function cannonSpam(h: HealerApi, tracker: PoisonTracker): Spam {
  return {
    tracker,
    eggDamage: stallReds(h),
    goalTick: GOAL_END,
    best: GOAL_END,
    // 12s's death brings out the 8th, so there's always a reserve left until then
    lastCheckTick: 0,
    at: CREVICE,
    // a fresh 8th can take 15 foods in a row
    mostFoods: 16,
    // 30s, 36s and 42s first while the 8th walks up, ones about to eat reds last
    group: (healer) => (RPS.includes(healer.id) ? (redsComing(h, healer) ? 1.5 : 1) : 2),
  };
}

/**
 * Aim for the soonest end you can actually make from 84.0, so you don't waste food on one that isn't possible. After a
 * 4x restock, it's usually 87.0. Starts from where you're standing, e.g. at the dispenser with a follower.
 */
function aimForSoonestEnd(h: HealerApi, spam: Spam): void {
  const end = spamEnd(h, { ...spam, goalTick: GOAL_END }, h.game.tick, h.me.position);
  if (end !== spam.goalTick) {
    spam.goalTick = end;
    h.note(`aims for ${typedTime(end)}`);
  }
}
