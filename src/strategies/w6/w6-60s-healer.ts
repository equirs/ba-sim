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
} from "ba-sim/utils/penance";
import { rpThenBlock, spamWithRps, type BlockRun } from "ba-sim/presets";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

// after the first stock. The 6s takes several foods here even when the defender lures it a tick late
const RUN_UP = tile(46, 37);
// body blocks the 42s healer here, once the defender steps out to repair
const BLOCK_TILE = tile(46, 39);
// 2 south of the healer spawn, where the healer waits for the 24s, and with tofu the 18s
const AWAIT_SPAWN = tile(43, 43);
const NORTH_OF_BLOCK = tile(46, 38);

const SIX_SECOND = 1;
const TWELVE_SECOND = 2;
const EIGHTEEN_SECOND = 3;
const TWENTY_FOUR_SECOND = 4;
const FORTY_TWO_SECOND = 5;
const FORTY_EIGHT_SECOND = 6;
// the 6s's last food has to land at or after 18.0
const SIX_SECOND_LAST_CLICK = 17.4;
const SIX_SECOND_FOODS = 3;
// with a tofu first call, 4 food on the 6s right away need no food at 18.0
const TOFU_SIX_SECOND_FOODS = 4;
const TWELVE_SECOND_FOODS = 5;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;

// the first restock food lands 2 ticks after this, at 37.8, the latest that leaves time to apply 10 then 12 food
const LATEST_DISPENSER_ARRIVAL = 36.6;
const FORTY_TWO_FOODS = 10;
const FORTY_TWO_STANDING_CLICK = 45.6;
const FORTY_EIGHT_FIRST_CLICK = 50.4;
// the 42s has spawned by this time unless the last two healers are running a spawn late, at 48.0 and 54.0
const LATE_SPAWN_CHECK = 42.6;
const LATE_SPAWN_REACH = 2;
const LATE_SPAWN_STEP_CLICK = 53.4;
const LATE_SPAWN_SECOND_CLICK = 55.2;
const LATE_SPAWN_SPAM_TILE = tile(45, 42);
const RP_HEALERS = [EIGHTEEN_SECOND, TWENTY_FOUR_SECOND];
/** What the 1x and 2x codes do differently. */
interface Code {
  /** The first call's takes before the Stock-Up. */
  readonly takes: number;
  readonly eighteenFoods: number;
  readonly twentyFourFoods: number;
  /** The 18s's 2nd food lands at or after this, e.g. 21.0 for 2(21), or `null` for the 2x code's spacing. */
  readonly eighteenSecondAt: number | null;
  /** Whether a tofu first call puts 4 on the 6s at once, which takes a food the 1x code doesn't have. */
  readonly tofuSix: boolean;
  /** Ticks before the walk to the dispenser, so the defender lures the 6s rather than the player. */
  readonly stockDelay: number;
  /** Whether the healer player always calls "rp", since the code leaves the 18s and 24s to rp. */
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
    // reds can do without the 18s's rp
    reach: (id) => (id === TWENTY_FOUR_SECOND ? 8 : 2),
    rpsFrom: 0,
    // the rps leave little time, and the 42s's first food can land 2 ticks later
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
  // a poison hit past the goal, since one red usually kills a healer that only just outlives it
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

// the last time the player can click to leave and still reach the dispenser by the latest arrival, at 2 tiles a tick
function leaveForRestockBy(h: HealerApi): number {
  const runTicks = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2);
  return LATEST_DISPENSER_ARRIVAL - runTicks * TICK;
}

// stays beside the healer's next tile until the click, so the food lands on its first tick
function* followUntil(h: HealerApi, id: number, click: number, leaveBy: () => number): ScriptSteps {
  while (h.time < Math.min(click, leaveBy() - TICK / 2)) {
    const healer = h.game.healer(id);
    if (healer !== undefined && manhattan(h.me.position, healer.nextPosition) !== 1) {
      yield* h.send(h.clicks.walk(besideOf(h, healer.nextPosition)));
    } else {
      yield* h.wait();
    }
  }
}

function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// the closest tile the player can stand on north, south, east or west of the target, other than their own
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

// Three takes and a Stock-Up, with the first clicked on the way. A click on the tick the first take lands is lost, so
// the next click waits for the food.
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

function* stock(h: HealerApi, code: Code): ScriptSteps {
  yield* h.wait(code.stockDelay);
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* stockFirstCall(h, code.takes, { delay: code.stockDelay });
}

// Foods on the 6s and 12s bring out the 42s and 48s on time, so these come before the rest of the 18s's and 24s's.
function* feedSixAndTwelve(h: HealerApi, sixFoods: number, leaveBy: () => number): ScriptSteps {
  yield* feedUpTo(h, SIX_SECOND, sixFoods - foodsEaten(h, SIX_SECOND), { deadline: leaveBy });
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS - foodsEaten(h, TWELVE_SECOND), { deadline: leaveBy });
}

function* feedFirstCall(h: HealerApi, code: Code): ScriptSteps {
  const tofu = code.tofuSix && (yield* h.hearCall()) === "poisoned-tofu";
  const sixFoods = tofu ? TOFU_SIX_SECOND_FOODS : SIX_SECOND_FOODS;
  yield* h.send(h.clicks.walk(RUN_UP));
  yield* h.waitUntilTime(10.2);
  // with tofu all 4 go on at once, which still leaves time to reach the 12s for its 5
  yield* feedUpTo(h, SIX_SECOND, tofu ? TOFU_SIX_SECOND_FOODS : 2, { deadline: tofu ? SIX_SECOND_LAST_CLICK : 12.0 });
  // with tofu the 12s's first food is clicked straight after the 6s's last, since a walk first makes it late
  if (!tofu) {
    yield* h.send(h.clicks.walk(SPAWN_MEET));
    yield* h.waitUntilTime(13.2);
  }
  const leaveForEighteen = soonest(() => leaveForFreshSpawn(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_SPAWN));
  // the 6s's food at 18.0 caps the 12s's feeding, except with tofu
  const twelveUntil = () => (tofu ? leaveForEighteen() : Math.min(SIX_SECOND_LAST_CLICK, leaveForEighteen()));
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS, { deadline: twelveUntil });
  if (tofu) {
    // nothing is left to feed until the 18s, so the healer waits close to its spawn
    yield* h.send(h.clicks.walk(AWAIT_SPAWN));
  } else {
    yield* followUntil(h, SIX_SECOND, SIX_SECOND_LAST_CLICK, leaveForEighteen);
  }
  yield* feedSixAndTwelve(h, sixFoods, leaveForEighteen);
  yield* feedEighteenSecond(h, sixFoods, code);
  yield* h.waitUntilTime(TWENTY_FOUR_SECOND_SPAWN);
  yield* feedTwentyFourSecond(h, sixFoods, code);
}

// tells the team the 18s or 24s missed its code's food, or always with the 1x code, so the rps get reds
function callRp(h: HealerApi, code: Code): void {
  if (
    code.alwaysRp ||
    foodsEaten(h, EIGHTEEN_SECOND) < code.eighteenFoods ||
    foodsEaten(h, TWENTY_FOUR_SECOND) < code.twentyFourFoods
  ) {
    h.chat("rp");
  }
}

// the first food has to land in its window, and a last food at or after 21.0 kills it by 60.0 even if it wanders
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
    yield* h.send(h.clicks.walk(AWAIT_SPAWN));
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

function* returnWithSecondCall(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.waitUntilTime(30.6);
  yield* destroyOtherFood(h);
  yield* restock(h);
  yield* rpThenBlock(h, tracker, code.blockRun);
}

// Keeps walking to the block, since an earlier click would aim at the 42s's tile and arrive later. A click with a tick
// of the walk left lands on arrival. A player already there waits for the 42s to step next to them, since a click on a
// diagonal healer would pull them off the block.
function* awaitFortyTwoOnBlock(h: HealerApi): ScriptSteps {
  yield* h.waitUntil(() => {
    const ticksLeft = h.ticksToArrive();
    const margin = TICK / 2;
    return (
      (h.time > FORTY_TWO_STANDING_CLICK - margin && ticksLeft <= 1) || (h.time > 45.0 - margin && ticksLeft === 1)
    );
  });
}

// Holds the block for the 42s and 48s, whatever else is alive. Rps wait until they're dead or the call has changed,
// which the main's extend can hold past 60.6.
function* spamLastHealers(h: HealerApi, spam: Spam): ScriptSteps {
  yield* awaitFortyTwoOnBlock(h);
  const early = yield* spam(FORTY_TWO_SECOND, FORTY_TWO_FOODS, FORTY_EIGHT_FIRST_CLICK);
  // an earlier click would pull the player off the block
  yield* h.waitUntilTime(FORTY_EIGHT_FIRST_CLICK);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, 1, { deadline: 51.0 });
  const late = yield* spam(FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, 54.0);
  yield* spam(FORTY_EIGHT_SECOND, Infinity, Infinity);
  yield* spam(FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late, Infinity);
}

type Spam = (id: number, foods: number, deadline: number) => ScriptSteps<number>;

// Misses 60.0 either way, so this only ends the wave sooner. Waits off the block for the first of the late healers and
// clicks once it's close, then steps a tile north for the second unless the first is chasing the player. The second's
// first food lands within 5 ticks of its spawn, which keeps its poison timing.
function* spamLateHealers(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(SPAWN_MEET));
  const firstOf = () => h.game.healer(FORTY_TWO_SECOND);
  const isClose = () => {
    const first = firstOf();
    return first !== undefined && chebyshev(first.position, h.me.position) <= LATE_SPAWN_REACH;
  };
  yield* h.waitUntil(() => isClose() || h.time >= LATE_SPAWN_STEP_CLICK);
  const early = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS, { deadline: LATE_SPAWN_STEP_CLICK });
  const target = firstOf()?.target;
  if (target?.kind !== "player" || !sameTile(target.position, h.me.position)) {
    yield* h.send(h.clicks.walk(LATE_SPAWN_SPAM_TILE));
  }
  const late = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, { deadline: LATE_SPAWN_SECOND_CLICK });
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, Infinity);
  yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late);
}

function* killLastHealers(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  yield* h.waitUntilTime(LATE_SPAWN_CHECK);
  const onTime = h.game.healer(FORTY_TWO_SECOND) !== undefined;
  const spam: Spam = code.alwaysRp
    ? (id, foods, deadline) => spamWithRps(h, tracker, code.blockRun, { id, foods, deadline })
    : (id, foods, deadline) => feedUpTo(h, id, foods, { deadline });
  yield* onTime ? spamLastHealers(h, spam) : spamLateHealers(h);
}

function* playWave(h: HealerApi, tracker: PoisonTracker, code: Code): ScriptSteps {
  yield* stock(h, code);
  yield* feedFirstCall(h, code);
  callRp(h, code);
  yield* returnWithSecondCall(h, tracker, code);
  yield* killLastHealers(h, tracker, code);
  yield* finishHealers(h);
}

/**
 * The healer's half of the 60s wave 6, with the 1x code 3(18) 5 2(21) 2 // 0 0 1 1 10 11. A take and a Stock-Up leave
 * 12 of the first call, and the 18s and 24s always get an rp. The 2x code (toggle) is 3(18) 5 3 4 // 0 0 0 0 10 12, or
 * 4 5 3 4 with a tofu first call. Three takes and a Stock-Up leave at least 22 of the second, with other food for rps
 * after the call changes. A restock that gets back after 46.8 can't end the wave by 60.0.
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
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), playWave(h, tracker, twoX ? TWO_X : ONE_X));
  },
});
