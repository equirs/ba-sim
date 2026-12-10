import type { HealerApi, HealerView, PoisonFood, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { HEALER_DISPENSER } from "../../tiles";
import { feedNear, feedOnceOut, foodsOwed, healerNear, landAtOrAfter } from "./blue-feeding";
import { deadlinePassed, deadlineTime, type Deadline } from "../healer/healers";
import { lastFreshSpawnClick, leaveForFreshSpawn } from "../penance/spawn-timing";
import { stepOffRunnerPaths } from "../moving/moving";
import { rpOnTheWay, spamEnd, spamToTheEnd, type Spam } from "../healer/natural-ends";
import { eachTick } from "../each-tick";
import { typedTime } from "../penance/wave-end";
import { deathTick, regenOn, type PoisonTracker } from "../penance/poison";
import { restockStep, seenOnTheWay, takeOnCallChange } from "../healer/restocking";
import { TICK, waveTick } from "../../core/time";
import { livingHealer } from "../penance/last-seen";
import { followsMe } from "../penance/healer-targets";
import { eighthKill, killForEighth, spamHidingFromEighth, spawnCheckFrom } from "./eighth-spawn";

const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const FORTY_TWO = 7;
// the second call's rps land at or after these times (code)
const TWELVE_RP = 33.0;
const EIGHTEEN_RP = 36.0;
// the 12s dies before this spawn check, which brings out the 8th healer (user)
const EIGHTH_SPAWN = 66.0;
// the 12s's first rp of the second call lands before its poison ticks a 2, which is by then, and its second on or after
// 36.0 (user)
const TWELVE_FIRST_RP_BY = 45.0;
const TWELVE_SECOND_RP_FROM = 36.0;
// the latest the healer player leaves for the restock (recording 3: 48.6)
const LEAVE_BY = 49.2;
const FAR_REACH = 8;
const ON_THE_WAY = 4;
// the 4 left clicks on the dispenser once the call changes, then a stock-up (user)
const RESTOCK_TAKES = 4;
// the spam's goal, with the 8th healer out at 66.0 (user)
const GOAL_END = waveTick(84.0);
// the crevice south-east of the cannon, where the healers lured to the cannon gather, out of the 66s's sight (user)
const CREVICE = tile(42, 30);
const RPS = [THIRTY, THIRTY_SIX, FORTY_TWO];

/** The 18s's and 24s's foods all wave by the end of the second call, which depend on the first call's code. */
export interface BadBlueFoods {
  readonly eighteen: number;
  readonly twentyFour: number;
}

/**
 * Wave 9 bad blue (user's code). The second call gives the 12s 2 foods, so it dies before the 66.0 spawn check and the
 * 8th healer comes out then, the 18s, 30s, 36s and 42s 1 each, and the 24s 1 when the food allows. A 12s still short
 * gets its rps on the way to the dispenser (see {@link killForEighth}). The player waits there for the 60.6 call change,
 * takes the new call 4 times and stocks up, then spams the healers lured to the east cannon from the crevice, the 8th
 * too, for an 84.0 end.
 */
export function* playBadBlue(h: HealerApi, tracker: PoisonTracker, foods: BadBlueFoods): ScriptSteps {
  h.note("bad blue");
  const second = yield* feedBadSecondCall(h, tracker, foods);
  // the 12s, or the 18s, gets its food for the 8th's spawn on the way, after the 24s's rp (user)
  yield* killForEighth(h, tracker, second, DISPENSER_BY);
  yield* restockOnCallChange(h, second, twelveNeeds(h, tracker));
  const spam = cannonSpam(h, tracker);
  // a healer that followed the player to the dispenser, or lies on the way back, gets fed on the way (user)
  yield* rpOnTheWay(h, spam, { to: CREVICE, until: Infinity });
  const spamming = () => eachTick(() => aimForSoonestEnd(h, spam), spamToTheEnd(h, spam));
  yield* spamHidingFromEighth(h, tracker, CREVICE, spamming);
}

// how often the player sizes up the spam's end again, e.g. as the 8th comes up
const RECHECK_EVERY = 5;

/**
 * Sets the spam's goal to the soonest end the spam can make from 84.0, so no healer takes foods for an end the others
 * can't make (user: 87.0 is more likely than 84.0 after a 4 click restock).
 */
function aimForSoonestEnd(h: HealerApi, spam: Spam): void {
  if (h.game.tick % RECHECK_EVERY !== 0) {
    return;
  }
  const end = spamEnd(h, { ...spam, goal: GOAL_END }, h.game.tick);
  if (end !== spam.goal) {
    spam.goal = end;
    h.note(`aims for ${typedTime(end)}`);
  }
}

/** Feeds the second call by the code, returning its food. Each step counts what the healer ate, so it can join late. */
function* feedBadSecondCall(h: HealerApi, tracker: PoisonTracker, foods: BadBlueFoods): ScriptSteps<PoisonFood> {
  const call = yield* h.hearCall();
  yield* feedOnceOut(h, THIRTY, foodsOwed(h, THIRTY, 1), { deadline: lastFreshSpawnClick(30.0) + TICK });
  yield* landAtOrAfter(h, TWELVE_RP);
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0);
  // foods owed count the whole wave's: the first call's 1, then the first rp, as the second lands from 36.0
  yield* feedNear(h, TWELVE, foodsOwed(h, TWELVE, 2), { deadline: toThirtySix, reach: FAR_REACH });
  yield* feedOnceOut(h, THIRTY_SIX, foodsOwed(h, THIRTY_SIX, 1), { deadline: lastFreshSpawnClick(36.0) });
  yield* landAtOrAfter(h, EIGHTEEN_RP);
  const toFortyTwo = () => leaveForFreshSpawn(h, FORTY_TWO, 42.0);
  yield* feedNear(h, EIGHTEEN, foodsOwed(h, EIGHTEEN, foods.eighteen), { deadline: toFortyTwo, reach: FAR_REACH });
  const needs = twelveNeeds(h, tracker);
  // the player fetches the 12s for its rps before the 42s's spawn, and after if it must (user)
  yield* rpTwelve(h, call, needs, toFortyTwo);
  yield* feedOnceOut(h, FORTY_TWO, foodsOwed(h, FORTY_TWO, 1), { deadline: LEAVE_BY });
  yield* rpTwelve(h, call, needs, LEAVE_BY);
  // the 8th's spawn beats the 24s's rp when the food runs short (user)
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

// the second call foods the 30s, 36s and 42s still need
function foodsLeftToFeed(h: HealerApi): number {
  return RPS.reduce((sum, id) => sum + foodsOwed(h, id, 1), 0);
}

/** What the 12s needs for the 8th's spawn: whether it dies before the 66.0 check, and whether a food goes in now. */
interface TwelveNeeds {
  readonly dies: (twelve: HealerView) => boolean;
  /** One food now kills it, or one a few ticks later wouldn't either, so it needs more. A later food deals more. */
  readonly foodNow: (twelve: HealerView) => boolean;
}

// how many ticks later a food on the 12s is checked against
const LATER = 5;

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

function livingTwelve(h: HealerApi): HealerView | undefined {
  return livingHealer(h, TWELVE);
}

/**
 * Feeds the 12s its first rp of the second call by 45.0, walking to it if out of reach, then from 36.0 more rps while
 * it stays near, until its poison kills it before the 66.0 check (user).
 */
function* rpTwelve(h: HealerApi, call: PoisonFood, needs: TwelveNeeds, deadline: Deadline): ScriptSteps {
  for (;;) {
    const twelve = livingTwelve(h);
    const firstRp = foodsOwed(h, TWELVE, 2) > 0;
    const by = firstRp ? Math.min(deadlineTime(deadline), TWELVE_FIRST_RP_BY) : deadline;
    const near = healerNear(h, TWELVE, FAR_REACH);
    // the player only fetches the 12s for its first rp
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
    // a feed that can't start returns at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// the call change the 4 takes wait for, as the healer player hears it
const CALL_CHANGE = 60.6;
// ticks to spare on the way, e.g. for the walk around the cannon and the destroys
const SPARE_TICKS = 3;
// the player reaches the dispenser by then for the call change
const DISPENSER_BY = waveTick(CALL_CHANGE) - SPARE_TICKS;
// the southmost row where a healer that sprays the player is still near the trap's runners, which it relures from
const SPRAYED_FROM_Y = 26;

// whether the player can stop for healers lured onto it to spray it, and still reach the dispenser by the call change
function sprayTime(h: HealerApi): boolean {
  const ticks = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2) + SPARE_TICKS;
  return h.me.position.y >= SPRAYED_FROM_Y && h.time + ticks * TICK <= CALL_CHANGE;
}

// the healers lured onto the player that can reach it, nearest first, as a wall stops some (e.g. in the pocket)
function comingToMe(h: HealerApi): HealerView[] {
  const coming = (healer: HealerView) => !sameTile(healer.nextPosition, healer.position);
  const distance = (healer: HealerView) => chebyshev(healer.position, h.me.position);
  return h.game.healers
    .filter((healer) => !healer.dying && !healer.zombie && followsMe(h, healer) && coming(healer))
    .sort((a, b) => distance(a) - distance(b));
}

/**
 * Meets the healers lured onto the player near the trap to get sprayed, while there's time, so they lose aggro there
 * and relure onto a teammate rather than follow the player to the dispenser (user).
 */
function* loseAggro(h: HealerApi): ScriptSteps {
  h.note("meets a healer for its spray");
  for (;;) {
    const [nearest] = comingToMe(h);
    if (nearest === undefined || !sprayTime(h)) {
      return;
    }
    // a healer beside the player sprays it on its next turn
    yield* chebyshev(nearest.position, h.me.position) <= 1
      ? h.send(h.clicks.walk(h.me.position))
      : stepOffRunnerPaths(h, nearest.position, { plan: true });
  }
}

/**
 * Walks to the dispenser off runner paths, around the trap's healers once a 30s, 36s or 42s with no target sees the way,
 * since one that relures onto the player follows it to the dispenser and gets lost there.
 */
function* toTheDispenser(h: HealerApi, second: PoisonFood, needs: TwelveNeeds): ScriptSteps {
  let around = false;
  while (chebyshev(h.me.position, HEALER_DISPENSER) > 1 || h.me.destination !== null) {
    around ||= seenOnTheWay(h, ({ id, target }) => RPS.includes(id) && target === null);
    if (comingToMe(h).length > 0 && sprayTime(h)) {
      yield* loseAggro(h);
      continue;
    }
    yield* twelveOnTheWay(h, second, needs)
      ? feedNear(h, TWELVE, 1, { deadline: Infinity, reach: ON_THE_WAY })
      : stepOffRunnerPaths(h, around ? restockStep(h) : HEALER_DISPENSER, { plan: true });
  }
}

// whether a 12s still short of its food for the 8th's spawn gets it on the way (recording 1: at 45.6)
function twelveOnTheWay(h: HealerApi, second: PoisonFood, needs: TwelveNeeds): boolean {
  const twelve = livingTwelve(h);
  const short = twelve !== undefined && !needs.dies(twelve) && needs.foodNow(twelve);
  return short && h.me.count(second) > 0 && healerNear(h, TWELVE, ON_THE_WAY);
}

// whether the 12s takes a food now: its first rp, or from 36.0 one more it needs for the 8th's spawn
function twelveFeedNow(h: HealerApi, twelve: HealerView, needs: TwelveNeeds): boolean {
  return foodsOwed(h, TWELVE, 2) > 0 || (landsFrom(h, TWELVE_SECOND_RP_FROM) && needs.foodNow(twelve));
}

// whether a food clicked now lands at or after the time, a tick after the click
function landsFrom(h: HealerApi, seconds: number): boolean {
  return h.time + TICK >= seconds - TICK / 2;
}

/**
 * Walks to the dispenser and destroys all food. Once the call changes, it takes the new call 4 times and stocks up,
 * which leaves 20 of the call and a few of each food in case it changes again (user, recording 3).
 */
function* restockOnCallChange(h: HealerApi, second: PoisonFood, needs: TwelveNeeds): ScriptSteps {
  yield* toTheDispenser(h, second, needs);
  yield* takeOnCallChange(h, second, RESTOCK_TAKES);
}

// the reds the 3 shooters fire through the cape's stall, a red of 3 each every 5 ticks, as damage a tick on the 8th once
// it stops north of the cannon, where it's nearest the launcher (recordings). Half of what the shots could do fit the
// sims best.
const STALL_RED_DAMAGE = 0.9;
const EIGHTH_STOP = tile(42, 36);

/**
 * Returns the stall's reds on W9's 8th healer as damage a tick, from when it walks up to its stop north of the cannon, a
 * tile a tick, until the stall ends. Pass it as a spam's egg damage.
 */
export function stallReds(h: HealerApi): (healer: HealerView, tick: number) => number {
  return (healer, tick) => {
    const stallEnd = h.game.stallEndsOn ?? 0;
    const arrives = h.game.tick + chebyshev(healer.position, EIGHTH_STOP);
    return healer.id === h.game.healersTotal && tick >= arrives && tick < stallEnd ? STALL_RED_DAMAGE : 0;
  };
}

function cannonSpam(h: HealerApi, tracker: PoisonTracker): Spam {
  return {
    tracker,
    eggDamage: stallReds(h),
    goal: GOAL_END,
    best: GOAL_END,
    // every healer has a reserve to bring out until the 8th, which the 12s's death brings
    lastCheck: 0,
    at: CREVICE,
    // a fresh 8th can take 15 foods in a row
    mostFoods: 16,
    // the 30s, 36s and 42s first, as the 8th comes up from its spawn (recordings)
    group: ({ id }) => (RPS.includes(id) ? 1 : 2),
  };
}
