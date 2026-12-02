import {
  chebyshev,
  healerScript,
  tile,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
} from "ba-sim";
import {
  BAD_BLUE,
  badBlue,
  deadlinePassed,
  feedNear,
  feedOnceOut,
  foodsOwed,
  healerNear,
  landAtOrAfter,
  NO_BLUE,
  playBadBlue,
  stopWhen,
  destroyOtherFood,
  endsLate,
  eachTick,
  feedAroundRunners,
  feedUpTo,
  followsMe,
  foodsEaten,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  healersOut,
  isNarnia,
  poisonTracker,
  seenOnTheWay,
  rpToTheDispenser,
  spamEnd,
  spamToTheEnd,
  typedTime,
  waitOffRunnerPaths,
  type Catch,
  heldAwayFrom,
  onCollector,
  type PoisonTracker,
  type Spam,
  type Deadline,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const TICK = 0.6;
const BY_TRAP = tile(46, 39);
// where the healer waits for the 12s, 18s and 24s to come up (recording)
const SPAWN_WAIT = tile(45, 41);
// where the healer waits for the 30s, 36s and 42s spawns (recording)
const SPAWN_SIDE = tile(43, 44);
const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const FORTY_TWO = 7;
// the 6s's foods before its rp, which lands at or after 27.0 and kills it for the collector's blue at 40.8
const SIX_FOODS = 8;
const SIX_RP = 27.0;
// the second call's rps land at or after these times (code)
const TWELVE_RP = 33.0;
const EIGHTEEN_RP = 36.0;
const TWENTY_FOUR_RP = 42.0;
// the main's Nuff's at 30.0 holds the first call, so its spare food lands on the 30s (user)
const NUFF_CALL = "nuff";
const RESTOCK_TAKES = 4;
// the latest the healer player leaves for the restock, which leaves time to spam the reserves
const LEAVE_FOR_RESTOCK = 45.0;
// rps on the way to the dispenser go in until then (recording: the 12s's at 46.2)
const RPS_ON_THE_WAY_BY = 48.0;
// and until then for healers lured onto the collector, about when the player passes the cannon's south side
const COLLECTOR_RPS_BY = 51.0;
// and until then for narnias, e.g. one passing the dispenser (user)
const NARNIA_RPS_BY = 54.0;
const ON_THE_WAY = 3;
const NARNIA_REACH = 6;
// the 30s and 36s come first in the spam until then, and the 42s after (code)
const FORTY_TWO_FROM = 66.0;
// the main's cooking cape holds the wave end check until then
const GOAL_END = Math.round(75.0 / TICK);
// a healer dying before the last spawn check ahead of the cape would bring out the 8th healer
const LAST_CHECK = Math.round(54.0 / TICK);

/**
 * Wave 9 blue. Stocks 15 of the first call (16 for tofu or worms), then feeds the code 9(27) - 1 - 2 - 3 - 1/0 so the 6s
 * dies around 40.8 for the collector's blue egg, whose zombie dies again with the rest at 75.0. The second call rps the
 * 12s, 18s and 24s at 33, 36 and 42 and gives the 30s, 36s and 42s their first foods. After a 4 take restock, it spams
 * the 30s and 36s, then the 42s, until each dies by 75.0. A bad blue switches to {@link playBadBlue}.
 */
export default healerScript({
  id: "w9-blue-healer",
  name: "W9 blue healer",
  role: "healer",
  waves: [9],
  codes: [
    {
      text: "W9 alch 2x (42)\n9(27) 1 2 3 1/0\n0 1(33) 1(36) 1(42) 0/1 1 1\n4x left click restock\n+0 0 0 0 5[66] 6[66] 8[72]",
      end: 75.0,
      // the collector's call once neither of the first two egg calls is blue, or the blue makes no zombie
      swaps: [
        {
          text: "W9 alch 2x (42 66)\n9(27) 1 2 3 1/0\n0 2(36) 1(36) 1(48)/0 0/1 1 1\n4x left click restock\n0 0 0 0/1[63] 2[63]/3[72] 4[72] 5[72]",
          chat: [NO_BLUE, BAD_BLUE],
          end: 87.0,
        },
      ],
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
  // the healer heads for the dispenser at once and calls on the way (user)
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  const firstCall = yield* stock(h);
  // the 6s comes to the collector east of the trap, so the healer meets it there and clicks it on the way (recording)
  yield* h.send(h.clicks.walk(BY_TRAP));
  yield* h.waitUntilTime(SIX_CLICK);
  yield* feedFirstCall(h);
  const spare = h.me.count(firstCall) > 0;
  if (spare) {
    h.chat(NUFF_CALL);
  }
  yield* feedThirtyOnSpawn(h, spare);
  // the collector calls a bad blue once the second egg call comes, or once the blue makes no zombie (user)
  if ((yield* stopWhen(() => badBlue(h), feedSecondCall(h, firstCall))) || badBlue(h)) {
    yield* playBadBlue(h, tracker);
    return;
  }
  yield* restockAndSpam(h, tracker);
}

// Alches the horn, then takes the first call twice and stocks up, which leaves 15 of it, or 16 of tofu or worms
function* stock(h: HealerApi): ScriptSteps<PoisonFood> {
  yield* h.waitUntilTime(0.6);
  yield* h.alchHorn();
  const call = yield* h.hearCall();
  for (const time of [1.2, 2.4]) {
    yield* h.waitUntilTime(time);
    yield* h.send(h.clicks.takePoison(call));
  }
  yield* h.waitUntilTime(3.0);
  yield* h.send(h.clicks.stockPoison());
  yield* h.waitUntilTime(3.6);
  return call;
}

/**
 * Feeds the first call, 9(27) - 1 - 2 - 3. Each spawn gets its foods as it comes to the player, and one that wanders off
 * is caught up on later, since the 6s's 8 foods before its rp time the blue.
 */
function* feedFirstCall(h: HealerApi): ScriptSteps {
  // one food on the 6s, then up to the 12s, which may lure onto the defender, so its first food lands on time (user)
  yield* feedOnceOut(h, SIX, 1, TO_TWELVE);
  yield* h.send(h.clicks.walk(TWELVE_SIDE));
  yield* h.waitUntil(() => healersOut(h) >= TWELVE || h.time >= TWELVE_BY);
  yield* feedUpTo(h, TWELVE, 1, TWELVE_BY);
  // the 18s walks up to the healer, so the 6s takes food until its first food's last click (recording)
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS), lastFreshSpawnClick(18.0) - TICK);
  yield* feedOnceOut(h, EIGHTEEN, 2, () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0));
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS), () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0));
  // the 24s's 3rd food lands by 27.0, before the 6s's rp (recording)
  yield* feedComing(h, TWENTY_FOUR, 3, SIX_RP);
  for (const [id, foods] of FIRST_CALL_FOODS) {
    yield* feedNear(h, id, { foods: foodsOwed(h, id, foods), deadline: SIX_RP });
  }
  yield* landAtOrAfter(h, SIX_RP);
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS + 1), 30.0 - TICK);
  // a 12s that followed the defender west comes back with it, and needs its food most (user's code)
  yield* feedNear(h, TWELVE, { foods: foodsOwed(h, TWELVE, 1), deadline: TO_THIRTY, reach: FAR_REACH });
  for (const [id, foods] of FIRST_CALL_FOODS) {
    yield* feedNear(h, id, { foods: foodsOwed(h, id, foods), deadline: TO_THIRTY });
  }
}

// the latest the healer leaves for the 30s's spawn
const TO_THIRTY = 29.4;
// how far the healer player goes for a 12s still owed its first call food
const FAR_REACH = 8;
const BESIDE = 2;

// the healer leaves the 6s then for the 12s's spawn, and chases the 12s until it eats (recording)
const SIX_CLICK = 9.0;
const TO_TWELVE = 11.4;
const TWELVE_SIDE = tile(44, 41);
const TWELVE_BY = 15.0;
// the first call's foods for the 12s, 18s and 24s
const FIRST_CALL_FOODS: readonly (readonly [number, number])[] = [
  [TWELVE, 1],
  [EIGHTEEN, 2],
  [TWENTY_FOUR, 3],
];

// how far the player goes for a healer that isn't the 6s
const REACH = 4;

/**
 * Waits on the spawn side for a fresh healer to come up rather than moving in (user), then feeds it while it stays
 * within reach. The first click goes once its next step is beside the player, so the food lands as it arrives.
 */
function* feedComing(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  yield* h.send(h.clicks.walk(SPAWN_WAIT));
  yield* waitOffRunnerPaths(h, () => comesBeside(h, healerId) || deadlinePassed(h, deadline));
  yield* feedNear(h, healerId, { foods, deadline });
}

function comesBeside(h: HealerApi, healerId: number): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer !== undefined && chebyshev(healer.nextPosition, h.me.position) <= 1;
}

/** Feeds the 30s its first food on spawn: the first call's spare food during the main's Nuff's, else the second's. */
function* feedThirtyOnSpawn(h: HealerApi, spare: boolean): ScriptSteps {
  yield* h.send(h.clicks.walk(SPAWN_SIDE));
  if (spare) {
    yield* feedOnceOut(h, THIRTY, 1, lastFreshSpawnClick(30.0));
  }
}

/** Feeds the second call, 1(33) - 1(36) - 1(42) for the 12s, 18s and 24s, and 1 each for the 30s, 36s and 42s. */
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood): ScriptSteps {
  const call = yield* waitForNewCall(h, firstCall);
  h.note(`second call ${call}`);
  // the 30s takes the second call's food when the first call's spare went on the 12s
  if (foodsEaten(h, THIRTY) === 0) {
    yield* feedOnceOut(h, THIRTY, 1, lastFreshSpawnClick(30.0) + TICK);
  }
  yield* landAtOrAfter(h, TWELVE_RP);
  // a far rp, e.g. a narnia, waits for the run to the dispenser rather than cost the fresh spawns' foods (user)
  yield* feedNear(h, TWELVE, { foods: 1, deadline: () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0), reach: FAR_REACH });
  yield* feedOnceOut(h, THIRTY_SIX, 1, lastFreshSpawnClick(36.0));
  yield* landAtOrAfter(h, EIGHTEEN_RP);
  yield* feedNear(h, EIGHTEEN, { foods: 1, deadline: () => leaveForFreshSpawn(h, FORTY_TWO, 42.0), reach: FAR_REACH });
  // a 42s missed in its window still gets its food before the restock, since the code's 8 more can't kill it alone
  yield* waitFeedingMissed(
    h,
    () => h.game.healers.some(({ id }) => id === FORTY_TWO) || deadlinePassed(h, LEAVE_FOR_RESTOCK),
  );
  yield* feedAroundRunners(h, FORTY_TWO, 1, { deadline: LEAVE_FOR_RESTOCK, plan: true });
  // an owed rp beside the player, or following it, goes in before the player walks off for another (user)
  for (const [id, foods] of WITH_RPS) {
    const reach = h.game.healers.some((healer) => healer.id === id && followsMe(h, healer)) ? REACH : BESIDE;
    yield* feedNear(h, id, { foods: foodsOwed(h, id, foods), deadline: LEAVE_FOR_RESTOCK, reach });
  }
  yield* landAtOrAfter(h, TWENTY_FOUR_RP);
  // a 24s far from the healer player gets its rp in the spam, since a later restock leaves less time for it
  yield* feedNear(h, TWENTY_FOUR, {
    foods: foodsOwed(h, TWENTY_FOUR, 4),
    deadline: LEAVE_FOR_RESTOCK,
    reach: FAR_REACH,
  });
  // a missed rp nearby goes in before the restock, the 12s's and 18s's first, as the first two rps (user)
  for (const [id, foods] of WITH_RPS) {
    yield* feedNear(h, id, { foods: foodsOwed(h, id, foods), deadline: LEAVE_FOR_RESTOCK, reach: FAR_REACH });
  }
}

/**
 * Waits off runner paths, feeding a 30s or 36s that missed its first food in its window when it comes within reach,
 * e.g. one that walks up while the player waits for the 42s (user).
 */
function* waitFeedingMissed(h: HealerApi, done: () => boolean): ScriptSteps {
  const missed = () => [THIRTY, THIRTY_SIX].find((id) => foodsOwed(h, id, 1) > 0 && healerNear(h, id));
  while (!done()) {
    const id = missed();
    if (id === undefined) {
      yield* waitOffRunnerPaths(h, () => done() || missed() !== undefined);
      continue;
    }
    const tick = h.game.tick;
    yield* feedNear(h, id, { foods: 1, deadline: () => (done() ? -Infinity : Infinity) });
    // a feed that can't start returns at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// the 12s's, 18s's and 24s's foods with their rps, and the 30s's, 36s's and 42s's first
const WITH_RPS: readonly (readonly [number, number])[] = [
  [TWELVE, 2],
  [EIGHTEEN, 3],
  [TWENTY_FOUR, 4],
  [THIRTY, 1],
  [THIRTY_SIX, 1],
  [FORTY_TWO, 1],
];

// waits for the call to change from the first, and returns the new one
function* waitForNewCall(h: HealerApi, first: PoisonFood): ScriptSteps<PoisonFood> {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== first, Infinity);
  return yield* h.hearCall();
}

/** Destroys the food the call doesn't need, then takes the call 4 times and stocks up (user). */
function* restock(h: HealerApi, spam: Spam): ScriptSteps {
  yield* destroyOtherFood(h);
  // rps passed on the way beat a dash to the dispenser: the 12s, 18s and 24s, as food pulls a lured 30s, 36s or 42s
  // off its lure, the collector's later, as a trip back to the cannon costs more, and narnias from further (user)
  const narnia = (healer: HealerView) => isNarnia(h, healer);
  const early = (healer: HealerView) =>
    healer.id < THIRTY && (h.time < RPS_ON_THE_WAY_BY || (h.time < COLLECTOR_RPS_BY && onCollector(h, healer)));
  const only = (healer: HealerView) => narnia(healer) || early(healer);
  const reach = (healer: HealerView) => (narnia(healer) ? NARNIA_REACH : ON_THE_WAY);
  // the way down keeps the player out of sight of the 30s, 36s and 42s with no target, which may relure onto it (user)
  const around = seenOnTheWay(h, ({ id, target }) => id >= THIRTY && target === null);
  yield* rpToTheDispenser(h, spam, { around, until: NARNIA_RPS_BY, only, reach });
  const call = yield* h.hearCall();
  // a wave sure to end late takes one less, so the stock-up leaves food for the calls after 75.0 (user)
  const takes = endsLate(h, [THIRTY, THIRTY_SIX, FORTY_TWO], SPAM_TILE) ? RESTOCK_TAKES - 1 : RESTOCK_TAKES;
  for (let take = 0; take < takes; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

// the healer player calls the end as it leaves for the restock, and again when it knows more by then, before the
// main's cape (user)
const RECALL_BY = 57.6;
const SPAM_FROM = Math.round(57.6 / TICK);
// the restock clicks left, about, when the end is called during the restock
const RESTOCK_LEFT = 1;

/**
 * Sets the goal to the soonest natural end the spam can make, and types it when it changes, so the main picks a longer
 * cape (user). 78.0, 81.0 and 84.0 are fine ends; later ones are bad. Each estimate starts over from 75.0, so a later one
 * can take back an early call.
 */
function callEnd(h: HealerApi, spam: Spam, from: number): void {
  const end = spamEnd(h, { ...spam, goal: GOAL_END }, from);
  if (end !== spam.goal) {
    spam.goal = end;
    h.chat(typedTime(end));
    h.note(`called ${typedTime(end)}`);
  }
}

/**
 * Restocks, then feeds the 30s and 36s first, since an rp on each before 66 saves a food (user), then the rest, and the
 * 42s first from 66.0 (code), until each dies by the end called.
 */
function* restockAndSpam(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  const spam: Spam = {
    tracker,
    goal: GOAL_END,
    best: GOAL_END,
    lastCheck: LAST_CHECK,
    at: SPAM_TILE,
    group: (healer) => spamGroup(h, healer),
    heldAway: (healer) => heldAwayFrom(h, healer, SPAM_TILE),
    catches: CATCHES,
  };
  callEnd(h, spam, SPAM_FROM);
  // the end is called again by the main's read, even with the restock still going (user)
  let recalled = false;
  const recall = (extra: number) => {
    recalled = true;
    const arrives = h.game.tick + Math.ceil(chebyshev(h.me.position, SPAM_TILE) / 2) + extra;
    callEnd(h, spam, Math.max(arrives, SPAM_FROM));
  };
  const recallOnTime = () => {
    if (!recalled && h.time >= RECALL_BY - TICK / 2) {
      recall(RESTOCK_LEFT);
    }
  };
  yield* eachTick(recallOnTime, restock(h, spam));
  if (!recalled) {
    recall(0);
  }
  yield* spamToTheEnd(h, spam);
}

// the horn of glory platform's lure tiles, west to east, where healers following a player on the platform land
const LURES = [tile(46, 22), tile(47, 23), tile(48, 24)];
// the player waits and feeds from these, each beside two lure tiles, so it doesn't body block healers on their way down
// (user)
const CATCHES: readonly Catch[] = [
  { at: tile(46, 23), lures: [LURES[0]!, LURES[1]!] },
  { at: tile(47, 24), lures: [LURES[1]!, LURES[2]!] },
];
const SPAM_TILE = CATCHES[0]!.at;

function spamGroup(h: HealerApi, { id }: HealerView): number {
  if (id === FORTY_TWO && h.time >= FORTY_TWO_FROM - TICK / 2) {
    return 0;
  }
  return id === THIRTY || id === THIRTY_SIX ? 1 : 2;
}
