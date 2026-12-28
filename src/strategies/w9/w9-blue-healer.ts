import { healerScript, tile, type HealerApi, type HealerView, type PoisonFood, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK, waveTick, eachTick, stopWhen, typedTime } from "ba-sim/utils/basics";
import {
  destroyOtherFood,
  feedAroundRunners,
  feedNear,
  feedOnceOut,
  feedUpTo,
  foodsOwed,
  landAtOrAfter,
  rpToTheDispenser,
  spamToTheEnd,
  stockFirstCall,
  type Deadline,
  type Spam,
  type Catch,
} from "ba-sim/utils/healer";
import { waitOffRunnerPaths } from "ba-sim/utils/movement";
import {
  followsMe,
  foodsEaten,
  healerNear,
  isWandering,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  livingHealer,
  poisonTracker,
  type PoisonTracker,
  likelyTarget,
  expectFood,
} from "ba-sim/utils/penance";
import {
  BAD_BLUE,
  badBlue,
  deadlinePassed,
  endsLate,
  heldAwayFrom,
  NO_BLUE,
  onCollector,
  playBadBlue,
  seenOnTheWay,
  spamEnd,
  BLUE_ONE_X,
  BLUE_TWO_X,
  blueFoodsDue,
  feedBlueRps,
  type BlueCode,
  W9_BLUE_FOODS,
} from "ba-sim/presets";
import { SPAWN_MEET } from "ba-sim/tiles";
import { NUFF_CALL } from "ba-sim/utils/calls";

// coll calls these if neither of the first two eggs is blue, or if there's no zombie
const BAD_BLUE_CHAT = [NO_BLUE, BAD_BLUE];

/**
 * 1x: 9(27) 1 1 1, stock 12 of the first call, 78.0 end at best. 2x alch (toggle): 9(27) 1 2 3, stock 15 (16 for
 * tofu/worms), 75.0 end.
 * 6s dies around 40.8 for coll's blue, the zombie dies again with the rest. Second call: rp the 12s, 18s and 24s, first
 * foods on the 30s, 36s and 42s. Restock 3-4 takes, spam the 30s and 36s, then the 42s.
 * If coll calls a bad blue, switch to {@link playBadBlue}.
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
          text: "W9 bad blue 1x (42 66)\n9(27) 1 1 1\n0 2(36) 1(36) 1(48) 1 1 1\n4x left click restock\n0 0 0 0 2[63]/3[72] 4[72] 5[72]",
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
          text: "W9 bad blue alch 2x (42 66)\n9(27) 1 2 3 1/0\n0 2(36) 1(36) 1(48)/0 0/1 1 1\n4x left click restock\n0 0 0 0/1[63] 2[63]/3[72] 4[72] 5[72]",
          chat: BAD_BLUE_CHAT,
          end: 87.0,
        },
      ],
    },
  ],
  params: { twoX: { kind: "toggle", label: "2x alch code", default: false } },
  *run(h, { twoX }) {
    expectFood(h, W9_BLUE_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(
      () => tracker.update(h.game.tick, h.game.healers),
      play(h, tracker, twoX ? BLUE_TWO_X : BLUE_ONE_X),
    );
  },
});

// leave the 6s here for the 12s's spawn, chase the 12s until it eats
const SIX_CLICK = 9.0;

const BY_TRAP = tile(46, 39);

function* play(h: HealerApi, tracker: PoisonTracker, code: BlueCode): ScriptSteps {
  const firstCall = yield* stockFirstCall(h, code.takes, { alch: code.alch });
  // 6s goes for coll east of trap, meet it there and click it on the way
  yield* h.startWalking(BY_TRAP);
  yield* h.waitUntilTime(SIX_CLICK);
  yield* feedFirstCall(h, code);
  const spare = h.me.count(firstCall) > 0;
  if (spare) {
    h.chat(NUFF_CALL);
  }
  yield* feedThirtyOnSpawn(h, spare);
  // coll calls a bad blue once second call isn't blue, or if there's no zombie
  if ((yield* stopWhen(() => badBlue(h), feedSecondCall(h, firstCall, code))) || badBlue(h)) {
    yield* playBadBlue(h, tracker, code.badBlue);
    return;
  }
  yield* restockAndSpam(h, tracker, code);
}

// leave for the 30s by now
const TO_THIRTY = 29.4;
// how far to go for a 12s that still needs its first call food
const FAR_REACH = 8;

const TO_TWELVE = 11.4;
const TWELVE_SIDE = tile(44, 41);
const TWELVE_BY = 15.0;

const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR, THIRTY, THIRTY_SIX, FORTY_TWO] = [1, 2, 3, 4, 5, 6, 7];
// 6s's foods before its rp. rp lands at or after 27.0, kills it at 40.8 for coll's blue
const SIX_FOODS = 8;
const SIX_RP = 27.0;

/**
 * First call, 9(27) on the 6s and the code's foods for the others. Feed each one as it comes to you. If one wanders
 * off, catch up later, the 6s needs its 8 foods first to time the blue.
 */
function* feedFirstCall(h: HealerApi, { firstCall }: BlueCode): ScriptSteps {
  const foodsOf = (id: number) => firstCall.find(([healer]) => healer === id)![1];
  // 1 on the 6s, then go up to the 12s since it may lure on def, so its first food lands on time
  yield* feedOnceOut(h, SIX, 1, { deadline: TO_TWELVE });
  yield* h.startWalking(TWELVE_SIDE);
  yield* h.waitUntil(() => h.game.healersOut >= TWELVE || h.time >= TWELVE_BY);
  yield* feedUpTo(h, TWELVE, 1, { deadline: TWELVE_BY });
  // 18s walks up to you, so keep feeding the 6s until you have to click the 18s
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: lastFreshSpawnClick(18.0) - TICK });
  yield* feedOnceOut(h, EIGHTEEN, foodsOf(EIGHTEEN), { deadline: () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0) });
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS), {
    deadline: () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0),
  });
  // finish the 24s by 27.0, before the 6s's rp
  yield* feedComing(h, TWENTY_FOUR, foodsOf(TWENTY_FOUR), SIX_RP);
  for (const [id, foods] of firstCall) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: SIX_RP });
  }
  yield* landAtOrAfter(h, SIX_RP, SIX);
  yield* feedOnceOut(h, SIX, foodsOwed(h, SIX, SIX_FOODS + 1), { deadline: 30.0 - TICK });
  // a 12s that followed def west comes back with them, feed it first
  yield* feedNear(h, TWELVE, foodsOwed(h, TWELVE, 1), { deadline: TO_THIRTY, reach: FAR_REACH });
  for (const [id, foods] of firstCall) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: TO_THIRTY });
  }
}

/**
 * Wait on the spawn side for a fresh healer to come to you, then feed it while it's in reach. First click when its next
 * step is beside you, so the food lands as it arrives.
 */
function* feedComing(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  yield* h.startWalking(SPAWN_MEET);
  yield* waitOffRunnerPaths(h, () => comesBeside(h, healerId) || deadlinePassed(h, deadline));
  yield* feedNear(h, healerId, foods, { deadline });
}

function comesBeside(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  return healer !== undefined && chebyshev(healer.nextPosition, h.me.position) <= 1;
}

// wait here for the 30s, 36s and 42s
const SPAWN_SIDE = tile(43, 44);

/** Feed the 30s as it spawns, either with spare first call food during main's Nuff's or with second call food. */
function* feedThirtyOnSpawn(h: HealerApi, spare: boolean): ScriptSteps {
  yield* h.startWalking(SPAWN_SIDE);
  if (spare) {
    yield* feedOnceOut(h, THIRTY, 1, { deadline: lastFreshSpawnClick(30.0) });
  }
}

const BESIDE = 2;

// how far to go for anyone but the 6s
const REACH = 4;

/** Second call: rps between the spawns, and 1 each on the 30s, 36s and 42s. */
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, code: BlueCode): ScriptSteps {
  const call = yield* waitForNewCall(h, firstCall);
  h.note(`second call ${call}`);
  const leave = code.leaveForRestock;
  const [beforeThirtySix, beforeFortyTwo, afterFortyTwo] = code.rps;
  // if the spare first call food went on the 12s, use second call food on the 30s
  if (foodsEaten(h, THIRTY) === 0) {
    yield* feedOnceOut(h, THIRTY, 1, { deadline: lastFreshSpawnClick(30.0) + TICK });
  }
  // leave far rps (e.g. a wandering healer) for the run to the dispenser, spawns need their food first
  yield* feedBlueRps(h, beforeThirtySix, () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0));
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: lastFreshSpawnClick(36.0) });
  yield* feedBlueRps(h, beforeFortyTwo, () => leaveForFreshSpawn(h, FORTY_TWO, 42.0));
  // if you missed the 42s's window, still feed it before the restock, the other 8 can't kill it alone
  yield* waitFeedingMissed(h, () => h.game.healer(FORTY_TWO) !== undefined || deadlinePassed(h, leave));
  yield* feedAroundRunners(h, FORTY_TWO, 1, { deadline: leave, plan: true });
  // feed any owed rp that's beside or following you before walking off to another
  for (const [id, foods] of blueFoodsDue(code, h.time)) {
    const reach = h.game.healers.some((healer) => healer.id === id && followsMe(h, healer)) ? REACH : BESIDE;
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: leave, reach });
  }
  // if the 24s is far, rp it during the spam instead, a late restock leaves less time for that
  yield* feedBlueRps(h, afterFortyTwo, leave);
  // get any missed rps nearby before the restock, 12s and 18s first
  for (const [id, foods] of blueFoodsDue(code, h.time)) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: leave, reach: FAR_REACH });
  }
}

// wait for the call to change, returns the new one
function* waitForNewCall(h: HealerApi, first: PoisonFood): ScriptSteps<PoisonFood> {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== first, Infinity);
  return yield* h.hearCall();
}

/**
 * Wait off runner paths. If a 30s or 36s missed its first food, feed it when it comes in reach, e.g. while you wait for
 * the 42s.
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
    // feed didn't start, so nothing used up the tick
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// call the end as you leave for the restock, and again by now if you know more, before main capes
const RECALL_BY = 57.6;
const SPAM_FROM = waveTick(57.6);
// roughly how many restock clicks are left if you call the end during the restock
const RESTOCK_LEFT = 1;

// lure tiles for the horn platform, west to east. healers following someone on the platform end up here
const LURES = [tile(46, 22), tile(47, 23), tile(48, 24)];
// feed from these. each is beside two lure tiles, so you don't block healers on their way down
const CATCHES: readonly Catch[] = [
  { at: tile(46, 23), lures: [LURES[0]!, LURES[1]!] },
  { at: tile(47, 24), lures: [LURES[1]!, LURES[2]!] },
];
const SPAM_TILE = CATCHES[0]!.at;

// main's cooking cape holds the check until this unless you type a later end
const UNCALLED_END = waveTick(75.0);
// any healer dying before this check brings out the 8th before the cape
const LAST_CHECK = waveTick(54.0);

/**
 * Restock, feed the 30s and 36s first since an rp on each before 66 saves a food. Then the rest, 42s first once it's
 * time, until they all die by the end you called.
 */
function* restockAndSpam(h: HealerApi, tracker: PoisonTracker, code: BlueCode): ScriptSteps {
  const spam: Spam & { readonly best: number } = {
    tracker,
    goalTick: UNCALLED_END,
    best: waveTick(code.end),
    lastCheckTick: LAST_CHECK,
    at: SPAM_TILE,
    group: (healer) => spamGroup(h, healer, code),
    heldAway: (healer) => heldAwayFrom(h, healer, SPAM_TILE),
    catches: CATCHES,
    ...(code.spamStaysPut ? { stayPut: true as const } : {}),
  };
  callEnd(h, spam, SPAM_FROM);
  // call the end again in time for main to see it, even if you're still restocking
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

// rps on the way to the dispenser until now (12s's at 46.2)
const RPS_ON_THE_WAY_BY = 48.0;
// until now for healers on coll, about when you pass the south side of the cannon
const COLLECTOR_RPS_BY = 51.0;
// until now for wandering healers, e.g. one by the dispenser
const WANDERING_RPS_BY = 54.0;
const ON_THE_WAY = 3;
const WANDERING_REACH = 6;

/** Destroy other food, take the call, stock up. */
function* restock(h: HealerApi, spam: Spam, { restockTakes }: BlueCode): ScriptSteps {
  yield* destroyOtherFood(h);
  // Rp the 12s, 18s and 24s on the way instead of running straight to the dispenser. Leave a lured 30s, 36s or 42s
  // alone, food pulls them off. Go later for ones on coll since coming back to the cannon costs more, and go further
  // for wandering healers.
  const wandering = (healer: HealerView) => isWandering(h, healer);
  const early = (healer: HealerView) =>
    healer.id < THIRTY && (h.time < RPS_ON_THE_WAY_BY || (h.time < COLLECTOR_RPS_BY && onCollector(h, healer)));
  const only = (healer: HealerView) => wandering(healer) || early(healer);
  const reach = (healer: HealerView) => (wandering(healer) ? WANDERING_REACH : ON_THE_WAY);
  // path down out of sight of any 30s, 36s or 42s without a target, they may relure on you
  const around = seenOnTheWay(h, (healer) => healer.id >= THIRTY && likelyTarget(h, healer) === null);
  yield* rpToTheDispenser(h, spam, { around, until: WANDERING_RPS_BY, only, reach });
  const call = yield* h.hearCall();
  // if the wave will end late, take one less so the stock leaves food for calls after 75.0
  const takes = endsLate(h, [THIRTY, THIRTY_SIX, FORTY_TWO], SPAM_TILE) ? restockTakes - 1 : restockTakes;
  for (let take = 0; take < takes; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

function spamGroup(h: HealerApi, { id }: HealerView, { fortyTwoFrom }: BlueCode): number {
  if (id === FORTY_TWO && h.time >= fortyTwoFrom - TICK / 2) {
    return 0;
  }
  return id === THIRTY || id === THIRTY_SIX ? 1 : 2;
}

/**
 * Work out the soonest natural end for the spam, type it when it changes so main picks a longer cape. 78.0, 81.0 and
 * 84.0 are fine, later is bad. Always start from the code's best end, so you can take back an early call.
 */
function callEnd(h: HealerApi, spam: Spam & { readonly best: number }, from: number): void {
  const end = spamEnd(h, { ...spam, goalTick: spam.best }, from);
  if (end !== spam.goalTick) {
    spam.goalTick = end;
    h.chat(typedTime(end));
    h.note(`called ${typedTime(end)}`);
  }
}
