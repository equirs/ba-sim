import {
  chebyshev,
  healerScript,
  TICK,
  tile,
  waveTick,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
} from "ba-sim";
import {
  BAD_BLUE,
  badBlue,
  deadlinePassed,
  destroyOtherFood,
  eachTick,
  endsLate,
  feedAroundRunners,
  feedNear,
  feedOnceOut,
  feedUpTo,
  followsMe,
  foodsEaten,
  foodsOwed,
  healerNear,
  heldAwayFrom,
  isNarnia,
  landAtOrAfter,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  livingHealer,
  NO_BLUE,
  onCollector,
  playBadBlue,
  poisonTracker,
  rpToTheDispenser,
  seenOnTheWay,
  spamEnd,
  spamToTheEnd,
  stockFirstCall,
  stopWhen,
  typedTime,
  waitOffRunnerPaths,
  type Catch,
  type Deadline,
  type PoisonTracker,
  BLUE_ONE_X,
  BLUE_TWO_X,
  blueFoodsDue,
  feedBlueRps,
  type BlueCode,
  type Spam,
} from "ba-sim/strats";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

const BY_TRAP = tile(46, 39);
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
// the main's Nuff's at 30.0 holds the first call, so its spare food lands on the 30s (user)
const NUFF_CALL = "nuff";
// rps on the way to the dispenser go in until then (recording: the 12s's at 46.2)
const RPS_ON_THE_WAY_BY = 48.0;
// and until then for healers lured onto the collector, about when the player passes the cannon's south side
const COLLECTOR_RPS_BY = 51.0;
// and until then for narnias, e.g. one passing the dispenser (user)
const NARNIA_RPS_BY = 54.0;
const ON_THE_WAY = 3;
const NARNIA_REACH = 6;
// the main's cooking cape holds the wave end check until then, unless the healer player types a later end
const UNCALLED_END = waveTick(75.0);
// a healer dying before the last spawn check ahead of the cape would bring out the 8th healer
const LAST_CHECK = waveTick(54.0);

// the collector's calls once neither of the first two egg calls is blue, or the blue makes no zombie
const BAD_BLUE_CHAT = [NO_BLUE, BAD_BLUE];

/**
 * Wave 9 blue. The 1x code 9(27) 1 1 1 stocks 12 of the first call for a 78.0 end at best. The 2x alch code (toggle)
 * 9(27) 1 2 3 stocks 15 (16 for tofu or worms) for 75.0. The 6s dies around 40.8 for the collector's blue egg, whose
 * zombie dies again with the rest. The second call rps the 12s, 18s and 24s and gives the 30s, 36s and 42s their first
 * foods. After a restock of 3 or 4 takes, it spams the 30s and 36s, then the 42s, until each dies by the end it calls. A
 * bad blue switches to {@link playBadBlue}.
 */
export default healerScript({
  id: "w9-blue-healer",
  name: "Blue healer",
  role: "healer",
  waves: [9],
  formats: ["DuoAtt"],
  codes: [
    {
      text: "W9 1x (42)\n9(27) 1 1 1\n0 1 1(42) 2[45](45) 1 1 1\n3x left click restock\n+0 0 0 0 4[69]/5 5[66]/6 7[72]",
      end: BLUE_ONE_X.end,
      swaps: [
        {
          text: "W9 1x (42 66)\n9(27) 1 1 1\n0 2(36) 1(36) 1(48) 1 1 1\n4x left click restock\n0 0 0 0 2[63]/3[72] 4[72] 5[72]",
          chat: BAD_BLUE_CHAT,
          end: 87.0,
        },
      ],
    },
    {
      text: "W9 alch 2x (42)\n9(27) 1 2 3 1/0\n0 1(33) 1(36) 1(42) 0/1 1 1\n4x left click restock\n+0 0 0 0 5[66] 6[66] 8[72]",
      end: BLUE_TWO_X.end,
      toggle: "twoX",
      swaps: [
        {
          text: "W9 alch 2x (42 66)\n9(27) 1 2 3 1/0\n0 2(36) 1(36) 1(48)/0 0/1 1 1\n4x left click restock\n0 0 0 0/1[63] 2[63]/3[72] 4[72] 5[72]",
          chat: BAD_BLUE_CHAT,
          end: 87.0,
        },
      ],
    },
  ],
  params: { twoX: { kind: "toggle", label: "2x alch code", default: false } },
  *run(h, { twoX }) {
    h.keepCalling();
    // counts the healers' hitsplats from the start, as a healer player does
    const tracker = poisonTracker();
    yield* eachTick(
      () => tracker.update(h.game.tick, h.game.healers),
      play(h, tracker, twoX ? BLUE_TWO_X : BLUE_ONE_X),
    );
  },
});

function* play(h: HealerApi, tracker: PoisonTracker, code: BlueCode): ScriptSteps {
  // the healer heads for the dispenser at once and calls on the way (user)
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  const firstCall = yield* stock(h, code);
  // the 6s comes to the collector east of the trap, so the healer meets it there and clicks it on the way (recording)
  yield* h.send(h.clicks.walk(BY_TRAP));
  yield* h.waitUntilTime(SIX_CLICK);
  yield* feedFirstCall(h, code);
  const spare = h.me.count(firstCall) > 0;
  if (spare) {
    h.chat(NUFF_CALL);
  }
  yield* feedThirtyOnSpawn(h, spare);
  // the collector calls a bad blue once the second egg call comes, or once the blue makes no zombie (user)
  if ((yield* stopWhen(() => badBlue(h), feedSecondCall(h, firstCall, code))) || badBlue(h)) {
    yield* playBadBlue(h, tracker, code.badBlue);
    return;
  }
  yield* restockAndSpam(h, tracker, code);
}

// Alches the horn for the 2x code, then takes the first call and stocks up
function* stock(h: HealerApi, code: BlueCode): ScriptSteps<PoisonFood> {
  if (code.alch) {
    yield* h.waitUntilTime(0.6);
    yield* h.alchHorn();
  }
  return yield* stockFirstCall(h, code.takes);
}

/**
 * Feeds the first call, 9(27) for the 6s and the code's foods for the others. Each spawn gets its foods as it comes to
 * the player, and one that wanders off is caught up on later, since the 6s's 8 foods before its rp time the blue.
 */
function* feedFirstCall(h: HealerApi, { firstCall }: BlueCode): ScriptSteps {
  const foodsOf = (id: number) => firstCall.find(([healer]) => healer === id)![1];
  // one food on the 6s, then up to the 12s, which may lure onto the defender, so its first food lands on time (user)
  yield* feedOnceOut(h, SIX, 1, { deadline: TO_TWELVE });
  yield* h.send(h.clicks.walk(TWELVE_SIDE));
  yield* h.waitUntil(() => h.game.healersOut >= TWELVE || h.time >= TWELVE_BY);
  yield* feedUpTo(h, TWELVE, 1, { deadline: TWELVE_BY });
  // the 18s walks up to the healer, so the 6s takes food until its first food's last click (recording)
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: lastFreshSpawnClick(18.0) - TICK });
  yield* feedOnceOut(h, EIGHTEEN, foodsOf(EIGHTEEN), { deadline: () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0) });
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS), {
    deadline: () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0),
  });
  // the 24s's last food lands by 27.0, before the 6s's rp (recording)
  yield* feedComing(h, TWENTY_FOUR, foodsOf(TWENTY_FOUR), SIX_RP);
  for (const [id, foods] of firstCall) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: SIX_RP });
  }
  yield* landAtOrAfter(h, SIX_RP);
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS + 1), { deadline: 30.0 - TICK });
  // a 12s that followed the defender west comes back with it, and needs its food most (user's code)
  yield* feedNear(h, TWELVE, foodsOwed(h, TWELVE, 1), { deadline: TO_THIRTY, reach: FAR_REACH });
  for (const [id, foods] of firstCall) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: TO_THIRTY });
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

// how far the player goes for a healer that isn't the 6s
const REACH = 4;

/**
 * Waits on the spawn side for a fresh healer to come up rather than moving in (user), then feeds it while it stays
 * within reach. The first click goes once its next step is beside the player, so the food lands as it arrives.
 */
function* feedComing(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  yield* h.send(h.clicks.walk(SPAWN_MEET));
  yield* waitOffRunnerPaths(h, () => comesBeside(h, healerId) || deadlinePassed(h, deadline));
  yield* feedNear(h, healerId, foods, { deadline });
}

function comesBeside(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  return healer !== undefined && chebyshev(healer.nextPosition, h.me.position) <= 1;
}

/** Feeds the 30s its first food on spawn: the first call's spare food during the main's Nuff's, else the second's. */
function* feedThirtyOnSpawn(h: HealerApi, spare: boolean): ScriptSteps {
  yield* h.send(h.clicks.walk(SPAWN_SIDE));
  if (spare) {
    yield* feedOnceOut(h, THIRTY, 1, { deadline: lastFreshSpawnClick(30.0) });
  }
}

/** Feeds the second call: the code's rps between the fresh spawns, and 1 each for the 30s, 36s and 42s. */
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, code: BlueCode): ScriptSteps {
  const call = yield* waitForNewCall(h, firstCall);
  h.note(`second call ${call}`);
  const leave = code.leaveForRestock;
  const [beforeThirtySix, beforeFortyTwo, afterFortyTwo] = code.rps;
  // the 30s takes the second call's food when the first call's spare went on the 12s
  if (foodsEaten(h, THIRTY) === 0) {
    yield* feedOnceOut(h, THIRTY, 1, { deadline: lastFreshSpawnClick(30.0) + TICK });
  }
  // a far rp, e.g. a narnia, waits for the run to the dispenser rather than cost the fresh spawns' foods (user)
  yield* feedBlueRps(h, beforeThirtySix, () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0));
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: lastFreshSpawnClick(36.0) });
  yield* feedBlueRps(h, beforeFortyTwo, () => leaveForFreshSpawn(h, FORTY_TWO, 42.0));
  // a 42s missed in its window still gets its food before the restock, since the code's 8 more can't kill it alone
  yield* waitFeedingMissed(h, () => h.game.healer(FORTY_TWO) !== undefined || deadlinePassed(h, leave));
  yield* feedAroundRunners(h, FORTY_TWO, 1, { deadline: leave, plan: true });
  // an owed rp beside the player, or following it, goes in before the player walks off for another (user)
  for (const [id, foods] of blueFoodsDue(code, h.time)) {
    const reach = h.game.healers.some((healer) => healer.id === id && followsMe(h, healer)) ? REACH : BESIDE;
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: leave, reach });
  }
  // a 24s far from the healer player gets its rp in the spam, since a later restock leaves less time for it
  yield* feedBlueRps(h, afterFortyTwo, leave);
  // a missed rp nearby goes in before the restock, the 12s's and 18s's first, as the first two rps (user)
  for (const [id, foods] of blueFoodsDue(code, h.time)) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: leave, reach: FAR_REACH });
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
    yield* feedNear(h, id, 1, { deadline: () => (done() ? -Infinity : Infinity) });
    // a feed that can't start returns at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// waits for the call to change from the first, and returns the new one
function* waitForNewCall(h: HealerApi, first: PoisonFood): ScriptSteps<PoisonFood> {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== first, Infinity);
  return yield* h.hearCall();
}

/** Destroys the food the call doesn't need, then takes the call by the code and stocks up (user). */
function* restock(h: HealerApi, spam: Spam, { restockTakes }: BlueCode): ScriptSteps {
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
  const takes = endsLate(h, [THIRTY, THIRTY_SIX, FORTY_TWO], SPAM_TILE) ? restockTakes - 1 : restockTakes;
  for (let take = 0; take < takes; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

// the healer player calls the end as it leaves for the restock, and again when it knows more by then, before the
// main's cape (user)
const RECALL_BY = 57.6;
const SPAM_FROM = waveTick(57.6);
// the restock clicks left, about, when the end is called during the restock
const RESTOCK_LEFT = 1;

/**
 * Sets the goal to the soonest natural end the spam can make, and types it when it changes, so the main picks a longer
 * cape (user). 78.0, 81.0 and 84.0 are fine ends; later ones are bad. Each estimate starts over from the code's best
 * end, so a later one can take back an early call.
 */
function callEnd(h: HealerApi, spam: Spam & { readonly best: number }, from: number): void {
  const end = spamEnd(h, { ...spam, goal: spam.best }, from);
  if (end !== spam.goal) {
    spam.goal = end;
    h.chat(typedTime(end));
    h.note(`called ${typedTime(end)}`);
  }
}

/**
 * Restocks, then feeds the 30s and 36s first, since an rp on each before 66 saves a food (user), then the rest, and the
 * 42s first from the code's time, until each dies by the end called.
 */
function* restockAndSpam(h: HealerApi, tracker: PoisonTracker, code: BlueCode): ScriptSteps {
  const spam: Spam & { readonly best: number } = {
    tracker,
    goal: UNCALLED_END,
    best: waveTick(code.end),
    lastCheck: LAST_CHECK,
    at: SPAM_TILE,
    group: (healer) => spamGroup(h, healer, code),
    heldAway: (healer) => heldAwayFrom(h, healer, SPAM_TILE),
    catches: CATCHES,
    ...(code.spamStaysPut ? { stayPut: true as const } : {}),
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
  yield* eachTick(recallOnTime, restock(h, spam, code));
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

function spamGroup(h: HealerApi, { id }: HealerView, { fortyTwoFrom }: BlueCode): number {
  if (id === FORTY_TWO && h.time >= fortyTwoFrom - TICK / 2) {
    return 0;
  }
  return id === THIRTY || id === THIRTY_SIX ? 1 : 2;
}
