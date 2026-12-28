import { healerScript, tile, type HealerApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, TICK, waveTick, eachTick } from "ba-sim/utils/basics";
import { destroyOtherFood, feedUpTo, finishHealers, landAtOrAfter, stockFirstCall } from "ba-sim/utils/healer";
import {
  foodsEaten,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  poisonTracker,
  type PoisonTracker,
  soonest,
  followsMe,
  expectFood,
} from "ba-sim/utils/penance";
import { rpThenBlock, spamWithRps, type BlockRun, W6_60S_FOODS } from "ba-sim/presets";
import { AWAIT_SPAWN, HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";
// block the 42s here once def steps out to repair
const BLOCK_TILE = tile(46, 39);
const NORTH_OF_BLOCK = tile(46, 38);

const [SIX_SECOND, TWELVE_SECOND, EIGHTEEN_SECOND, TWENTY_FOUR_SECOND, FORTY_TWO_SECOND, FORTY_EIGHT_SECOND] = [
  1, 2, 3, 4, 5, 6,
];
const FORTY_TWO_STANDING_CLICK = 45.6;
const RP_HEALERS = [EIGHTEEN_SECOND, TWENTY_FOUR_SECOND];
/** Differences between the 1x and 2x codes. */
interface Code {
  /** First call takes before stocking. */
  readonly takes: number;
  readonly eighteenFoods: number;
  readonly twentyFourFoods: number;
  /** 18s's 2nd food lands at or after this, e.g. 21.0 for 2(21). `null` for the 2x code's spacing. */
  readonly eighteenSecondAt: number | null;
  /** Whether to put 4 on the 6s right away if first call is tofu. 1x doesn't have the extra food for it. */
  readonly tofuSix: boolean;
  /** Ticks to wait before going to the dispenser, so the 6s lures on def and not you. */
  readonly stockDelay: number;
  /** Whether to always call "rp", since the code leaves the 18s and 24s to rps. */
  readonly alwaysRp: boolean;
  readonly blockRun: BlockRun;
}

const GOAL = waveTick(60.0);
const ONE_X: Code = {
  takes: 1,
  eighteenFoods: 2,
  twentyFourFoods: 2,
  eighteenSecondAt: 21.0,
  tofuSix: false,
  stockDelay: 1,
  alwaysRp: true,
  blockRun: {
    block: BLOCK_TILE,
    rps: RP_HEALERS,
    deathAfter: GOAL,
    // reds can cover for a missed 18s rp
    reach: (id) => (id === TWENTY_FOUR_SECOND ? 8 : 2),
    rpsFrom: 0,
    // rps leave little time, and the 42s's first food can land 2 ticks later
    onBlockBy: FORTY_TWO_STANDING_CLICK + 2 * TICK,
  },
};
const TWO_X: Code = {
  takes: 2,
  eighteenFoods: 3,
  twentyFourFoods: 4,
  eighteenSecondAt: null,
  tofuSix: true,
  stockDelay: 0,
  alwaysRp: false,
  // allow a poison hit past the goal, one red usually makes up for it
  blockRun: {
    block: BLOCK_TILE,
    rps: RP_HEALERS,
    deathAfter: GOAL + 5,
    reach: () => 1,
    rpsFrom: 40.2,
    onBlockBy: FORTY_TWO_STANDING_CLICK,
    wait: { tile: NORTH_OF_BLOCK, leaveAt: 40.2 },
  },
};

/**
 * 1x: 3(18) 5 2(21) 2 // 0 0 1 1 10 11. 2x (toggle): 3(18) 5 3 4 // 0 0 0 0 10 12, or 4 5 3 4 on tofu.
 * 1x takes once, and the 18s and 24s always need an rp. 2x takes 3 times, with other food for rps after the call
 * changes.
 * Must be back from the restock by 46.8 for a 60.0 end.
 */
export default healerScript({
  id: "w6-60s-healer",
  name: "60s healer",
  role: "healer",
  waves: [6],
  formats: ["DuoAtt"],
  codes: [
    { text: "W6 1x (42 48)\n3(18) 5 2(21) 2\n3x left click restock\n0 0 1 1 10 11", end: 60.0 },
    { text: "W6 2x (42 48)\n3(18)/4 5 3 4\n3x left click restock\n0 0 0 0 10 12", end: 60.0, toggle: "twoX" },
  ],
  params: { twoX: { kind: "toggle", label: "2x code", default: false } },
  *run(h, { twoX }) {
    expectFood(h, W6_60S_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), playWave(h, tracker, twoX ? TWO_X : ONE_X));
  },
});

function* playWave(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  yield* stockFirstCall(h, code.takes, { delayTicks: code.stockDelay });
  yield* feedFirstCall(h, code);
  callRp(h, code);
  yield* returnWithSecondCall(h, tracker, code);
  yield* killLastHealers(h, tracker, code);
  yield* finishHealers(h);
}

// go here after stocking, 6s takes several foods here even if def's lure is a tick late
const RUN_UP = tile(46, 37);
// 6s's last food must land at or after 18.0
const SIX_SECOND_LAST_CLICK = 17.4;
const SIX_SECOND_FOODS = 3;
// tofu: 4 on the 6s right away, so none needed at 18.0
const TOFU_SIX_SECOND_FOODS = 4;
const TWELVE_SECOND_FOODS = 5;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;

function* feedFirstCall(h: HealerApi, code: Code): ScriptSteps {
  const tofu = code.tofuSix && (yield* h.hearCall()) === "poisoned-tofu";
  const sixFoods = tofu ? TOFU_SIX_SECOND_FOODS : SIX_SECOND_FOODS;
  yield* h.startWalking(RUN_UP);
  yield* h.waitUntilTime(10.2);
  // tofu: all 4 at once still leaves time to get 5 on the 12s
  yield* feedUpTo(h, SIX_SECOND, tofu ? TOFU_SIX_SECOND_FOODS : 2, { deadline: tofu ? SIX_SECOND_LAST_CLICK : 12.0 });
  // tofu: click the 12s right after the 6s's last food, walking first makes it late
  if (!tofu) {
    yield* h.startWalking(SPAWN_MEET);
    yield* h.waitUntilTime(13.2);
  }
  const leaveForEighteen = soonest(() => leaveForFreshSpawn(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_SPAWN));
  // 6s's food at 18.0 cuts off the 12s's feeding, except on tofu
  const twelveUntil = () => (tofu ? leaveForEighteen() : Math.min(SIX_SECOND_LAST_CLICK, leaveForEighteen()));
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS, { deadline: twelveUntil });
  if (tofu) {
    // nothing left to feed until the 18s, wait near the spawn
    yield* h.startWalking(AWAIT_SPAWN);
  } else {
    yield* followUntil(h, SIX_SECOND, SIX_SECOND_LAST_CLICK, leaveForEighteen);
  }
  yield* feedSixAndTwelve(h, sixFoods, leaveForEighteen);
  yield* feedEighteenSecond(h, sixFoods, code);
  yield* h.waitUntilTime(TWENTY_FOUR_SECOND_SPAWN);
  yield* feedTwentyFourSecond(h, sixFoods, code);
}

// stay beside the healer's next tile until the click, so the food lands on its first tick
function* followUntil(h: HealerApi, id: number, click: number, leaveBy: () => number): ScriptSteps {
  while (h.time < Math.min(click, leaveBy() - TICK / 2)) {
    const healer = h.game.healer(id);
    if (healer !== undefined && manhattan(h.me.position, healer.nextPosition) !== 1) {
      yield* h.startWalking(besideOf(h, healer.nextPosition));
    } else {
      yield* h.wait();
    }
  }
}

function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// closest tile n/s/e/w of the target that isn't its own
function besideOf(h: HealerApi, target: Tile): Tile {
  const from = h.me.position;
  const around = [
    tile(target.x, target.y + 1),
    tile(target.x, target.y - 1),
    tile(target.x + 1, target.y),
    tile(target.x - 1, target.y),
  ].filter((t) => h.game.isWalkable(t) && !sameTile(t, from));
  return around.reduce((best, t) => (manhattan(from, t) < manhattan(from, best) ? t : best));
}

// 6s and 12s bring out the 42s and 48s on time, so feed them before finishing the 18s and 24s
function* feedSixAndTwelve(h: HealerApi, sixFoods: number, leaveBy: () => number): ScriptSteps {
  yield* feedUpTo(h, SIX_SECOND, sixFoods - foodsEaten(h, SIX_SECOND), { deadline: leaveBy });
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS - foodsEaten(h, TWELVE_SECOND), { deadline: leaveBy });
}

// first food lands in its window, last food at or after 21.0 kills it by 60.0 even if it wanders
function* feedEighteenSecond(h: HealerApi, sixFoods: number, code: Code): ScriptSteps {
  const leaveForTwentyFour = soonest(() => leaveForFreshSpawn(h, TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_SPAWN));
  yield* feedUpTo(h, EIGHTEEN_SECOND, 1, { deadline: lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN) });
  yield* feedSixAndTwelve(h, sixFoods, leaveForTwentyFour);
  if (code.eighteenSecondAt === null) {
    yield* feedUpTo(h, EIGHTEEN_SECOND, 1, { deadline: 21.0 });
    yield* h.waitUntilTime(20.4);
  } else {
    yield* landAtOrAfter(h, code.eighteenSecondAt);
  }
  const owed = code.eighteenFoods - foodsEaten(h, EIGHTEEN_SECOND);
  yield* feedUpTo(h, EIGHTEEN_SECOND, owed, { deadline: leaveForTwentyFour });
  if (h.time < TWENTY_FOUR_SECOND_SPAWN - TICK) {
    yield* h.startWalking(AWAIT_SPAWN);
  }
}

function* feedTwentyFourSecond(h: HealerApi, sixFoods: number, code: Code): ScriptSteps {
  const leaveBy = () => leaveForRestockBy(h);
  const first = yield* feedUpTo(h, TWENTY_FOUR_SECOND, 1, {
    deadline: Math.min(lastFreshSpawnClick(TWENTY_FOUR_SECOND_SPAWN), leaveBy()),
  });
  yield* feedSixAndTwelve(h, sixFoods, leaveBy);
  yield* feedUpTo(h, EIGHTEEN_SECOND, code.eighteenFoods - foodsEaten(h, EIGHTEEN_SECOND), { deadline: leaveBy });
  yield* feedUpTo(h, TWENTY_FOUR_SECOND, code.twentyFourFoods - first, { deadline: leaveBy });
}

// first restock food lands 2 ticks after this at 37.8, latest that leaves time for 10 then 12 food
const LATEST_DISPENSER_ARRIVAL = 36.6;

// last time you can leave and still make the latest arrival, running 2 tiles a tick
function leaveForRestockBy(h: HealerApi): number {
  const runTicks = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2);
  return LATEST_DISPENSER_ARRIVAL - runTicks * TICK;
}

// tell the team if the 18s or 24s is short so they get reds. 1x always calls it
function callRp(h: HealerApi, code: Code): void {
  if (
    code.alwaysRp ||
    foodsEaten(h, EIGHTEEN_SECOND) < code.eighteenFoods ||
    foodsEaten(h, TWENTY_FOUR_SECOND) < code.twentyFourFoods
  ) {
    h.chat("rp");
  }
}

function* returnWithSecondCall(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  yield* h.startWalking(HEALER_DISPENSER);
  yield* h.waitUntilTime(30.6);
  yield* destroyOtherFood(h);
  yield* restock(h);
  yield* rpThenBlock(h, tracker, code.blockRun);
}

// 3 takes and a stock, first click on the way. Clicks are lost on the tick the first take lands, so wait for it.
function* restock(h: HealerApi): ScriptSteps {
  const food = yield* h.hearCall();
  yield* h.send(h.clicks.takePoison(food));
  yield* h.waitUntilOn(HEALER_DISPENSER);
  yield* h.wait();
  yield* h.wait();
  yield* h.send(h.clicks.takePoison(food));
  yield* h.send(h.clicks.takePoison(food));
  yield* h.send(h.clicks.stockPoison());
}

type Spam = (id: number, foods: number, deadline: number) => ScriptSteps<number>;

// 42s is out by now, unless the last two healers are a spawn late (48.0 and 54.0)
const LATE_SPAWN_CHECK = 42.6;

function* killLastHealers(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  yield* h.waitUntilTime(LATE_SPAWN_CHECK);
  const onTime = h.game.healer(FORTY_TWO_SECOND) !== undefined;
  const spam: Spam = code.alwaysRp
    ? (id, foods, deadline) => spamWithRps(h, tracker, code.blockRun, { id, foods, deadline })
    : (id, foods, deadline) => feedUpTo(h, id, foods, { deadline });
  yield* onTime ? spamLastHealers(h, spam) : spamLateHealers(h);
}

const FORTY_TWO_FOODS = 10;
const FORTY_EIGHT_FIRST_CLICK = 50.4;

// Hold the block for the 42s and 48s no matter what else is alive. Do rps once they're dead or the call changes, which
// main can delay past 60.6.
function* spamLastHealers(h: HealerApi, spam: Spam): ScriptSteps {
  yield* awaitFortyTwoOnBlock(h);
  const early = yield* spam(FORTY_TWO_SECOND, FORTY_TWO_FOODS, FORTY_EIGHT_FIRST_CLICK);
  // clicking earlier would pull you off the block
  yield* h.waitUntilTime(FORTY_EIGHT_FIRST_CLICK);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, 1, { deadline: 51.0 });
  const late = yield* spam(FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, 54.0);
  yield* spam(FORTY_EIGHT_SECOND, Infinity, Infinity);
  yield* spam(FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late, Infinity);
}

// Keep walking to the block, clicking the 42s early would path to its tile and take longer. With 1 tick left to walk, a
// click lands on arrival.
// If you're already there, wait for the 42s to be next to you, clicking a diagonal healer pulls you off the block.
function* awaitFortyTwoOnBlock(h: HealerApi): ScriptSteps {
  yield* h.waitUntil(() => {
    const ticksLeft = h.ticksToArrive();
    const margin = TICK / 2;
    return (
      (h.time > FORTY_TWO_STANDING_CLICK - margin && ticksLeft <= 1) || (h.time > 45.0 - margin && ticksLeft === 1)
    );
  });
}

const LATE_SPAWN_REACH = 2;
const LATE_SPAWN_STEP_CLICK = 53.4;
const LATE_SPAWN_SECOND_CLICK = 55.2;
const LATE_SPAWN_SPAM_TILE = tile(45, 42);

// 60.0 is gone either way, this just ends it sooner. Wait off the block for the first late healer, click it once it's
// close, then step 1n for the second unless the first is on you.
// The second's first food must land within 5 ticks of its spawn to keep its poison timer.
function* spamLateHealers(h: HealerApi): ScriptSteps {
  yield* h.startWalking(SPAWN_MEET);
  const firstOf = () => h.game.healer(FORTY_TWO_SECOND);
  const isClose = () => {
    const first = firstOf();
    return first !== undefined && chebyshev(first.position, h.me.position) <= LATE_SPAWN_REACH;
  };
  yield* h.waitUntil(() => isClose() || h.time >= LATE_SPAWN_STEP_CLICK);
  const early = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS, { deadline: LATE_SPAWN_STEP_CLICK });
  const first = firstOf();
  if (first === undefined || !followsMe(h, first)) {
    yield* h.startWalking(LATE_SPAWN_SPAM_TILE);
  }
  const late = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, { deadline: LATE_SPAWN_SECOND_CLICK });
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, Infinity);
  yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late);
}
