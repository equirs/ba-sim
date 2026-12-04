import {
  chebyshev,
  healerScript,
  sameTile,
  TICK,
  tile,
  waveTick,
  type HealerApi,
  type HealerView,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  destroyOtherFood,
  eachTick,
  feedUpTo,
  foodsEaten,
  killLeftovers,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  outlivesPoison,
  poisonTracker,
  soonest,
  type PoisonTracker,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

// after the first stock. The 6s takes several foods here even when the defender lures it a tick late (user)
const RUN_UP = tile(46, 37);
// body blocks the 42s healer here, once the defender steps out to repair
const BLOCK_TILE = tile(46, 39);
const SPAWN_APPROACH = tile(45, 41);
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
// with a tofu first call, 4 food on the 6s right away need no food at 18.0 (user)
const TOFU_SIX_SECOND_FOODS = 4;
const TWELVE_SECOND_FOODS = 5;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const EIGHTEEN_SECOND_FOODS = 3;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;
const TWENTY_FOUR_SECOND_FOODS = 4;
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
// a poison hit past 60.0, since one red usually kills a healer that only just outlives it
const RP_DEATH_AFTER = waveTick(60.0) + 5;
// how many tiles an rp may add to the run to the block
const RP_DETOUR = 1;
// the last rp click, which leaves time to reach the block for the 42s
const RP_CUTOFF = 44.4;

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

function* stockFirstCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.waitUntilTime(1.2);
  yield* h.takePoison(yield* h.hearCall());
  yield* h.takePoison(yield* h.hearCall());
  yield* h.stockPoison();
}

// Foods on the 6s and 12s bring out the 42s and 48s on time, so these come before the rest of the 18s's and 24s's.
function* feedSixAndTwelve(h: HealerApi, sixFoods: number, leaveBy: () => number): ScriptSteps {
  yield* feedUpTo(h, SIX_SECOND, sixFoods - foodsEaten(h, SIX_SECOND), { deadline: leaveBy });
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS - foodsEaten(h, TWELVE_SECOND), { deadline: leaveBy });
}

function* feedFirstCall(h: HealerApi): ScriptSteps {
  const tofu = (yield* h.hearCall()) === "poisoned-tofu";
  const sixFoods = tofu ? TOFU_SIX_SECOND_FOODS : SIX_SECOND_FOODS;
  yield* h.send(h.clicks.walk(RUN_UP));
  yield* h.waitUntilTime(10.2);
  // with tofu all 4 go on at once, which still leaves time to reach the 12s for its 5 (user)
  yield* feedUpTo(h, SIX_SECOND, tofu ? TOFU_SIX_SECOND_FOODS : 2, { deadline: tofu ? SIX_SECOND_LAST_CLICK : 12.0 });
  // with tofu the 12s's first food is clicked straight after the 6s's last, since a walk first makes it late (user)
  if (!tofu) {
    yield* h.send(h.clicks.walk(SPAWN_APPROACH));
    yield* h.waitUntilTime(13.2);
  }
  const leaveForEighteen = soonest(() => leaveForFreshSpawn(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_SPAWN));
  // the 6s's food at 18.0 caps the 12s's feeding, except with tofu
  const twelveUntil = () => (tofu ? leaveForEighteen() : Math.min(SIX_SECOND_LAST_CLICK, leaveForEighteen()));
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS, { deadline: twelveUntil });
  if (tofu) {
    // nothing is left to feed until the 18s, so the healer waits close to its spawn (user)
    yield* h.send(h.clicks.walk(AWAIT_SPAWN));
  } else {
    yield* followUntil(h, SIX_SECOND, SIX_SECOND_LAST_CLICK, leaveForEighteen);
  }
  yield* feedSixAndTwelve(h, sixFoods, leaveForEighteen);
  yield* feedEighteenSecond(h, sixFoods);
  yield* h.waitUntilTime(TWENTY_FOUR_SECOND_SPAWN);
  yield* feedTwentyFourSecond(h, sixFoods);
}

// tells the team the 18s or 24s missed its code's food, so the 42s or 48s comes late and the wave runs long (user)
function callRp(h: HealerApi): void {
  if (
    foodsEaten(h, EIGHTEEN_SECOND) < EIGHTEEN_SECOND_FOODS ||
    foodsEaten(h, TWENTY_FOUR_SECOND) < TWENTY_FOUR_SECOND_FOODS
  ) {
    h.chat("rp");
  }
}

// the first food has to land in its window, and a last food at or after 21.0 kills it by 60.0 even if it wanders
function* feedEighteenSecond(h: HealerApi, sixFoods: number): ScriptSteps {
  const leaveForTwentyFour = soonest(() => leaveForFreshSpawn(h, TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_SPAWN));
  const first = yield* feedUpTo(h, EIGHTEEN_SECOND, 1, { deadline: lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN) });
  yield* feedSixAndTwelve(h, sixFoods, leaveForTwentyFour);
  const second = yield* feedUpTo(h, EIGHTEEN_SECOND, 1, { deadline: 21.0 });
  yield* h.waitUntilTime(20.4);
  yield* feedUpTo(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - first - second, { deadline: leaveForTwentyFour });
  if (h.time < TWENTY_FOUR_SECOND_SPAWN - TICK) {
    yield* h.send(h.clicks.walk(AWAIT_SPAWN));
  }
}

function* feedTwentyFourSecond(h: HealerApi, sixFoods: number): ScriptSteps {
  const leaveBy = () => leaveForRestockBy(h);
  const first = yield* feedUpTo(h, TWENTY_FOUR_SECOND, 1, {
    deadline: Math.min(lastFreshSpawnClick(TWENTY_FOUR_SECOND_SPAWN), leaveBy()),
  });
  yield* feedSixAndTwelve(h, sixFoods, leaveBy);
  yield* feedUpTo(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), { deadline: leaveBy });
  yield* feedUpTo(h, TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_FOODS - first, { deadline: leaveBy });
}

// an 18s or 24s that outlives RP_DEATH_AFTER on its poison and adds at most RP_DETOUR tiles to the run to the block
function rpInReach(h: HealerApi, tracker: PoisonTracker): HealerView | undefined {
  // eachTick updates the tracker after the steps, so it lags a tick here
  tracker.update(h.game.tick, h.game.healers);
  const me = h.me.position;
  const direct = chebyshev(me, BLOCK_TILE);
  return h.game.healers.find(
    (healer) =>
      RP_HEALERS.includes(healer.id) &&
      outlivesPoison(healer, h.game.tick, RP_DEATH_AFTER, tracker.estimate(healer)) &&
      chebyshev(me, healer.position) + chebyshev(healer.position, BLOCK_TILE) - direct <= RP_DETOUR,
  );
}

// feeds an rp close to the run to the block, then runs on
function* rpOnTheWay(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  while (h.time < RP_CUTOFF - TICK / 2 && h.ticksToArrive() > 0) {
    const rp = rpInReach(h, tracker);
    if (rp === undefined) {
      yield* h.wait();
      continue;
    }
    h.note("rp on the way to the block");
    yield* feedUpTo(h, rp.id, 1, { deadline: RP_CUTOFF });
    yield* h.send(h.clicks.walk(BLOCK_TILE));
  }
}

function* returnWithSecondCall(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.waitUntilTime(30.6);
  yield* destroyOtherFood(h);
  yield* restock(h);
  yield* h.send(h.clicks.walk(NORTH_OF_BLOCK));
  yield* h.waitUntilTime(40.2);
  yield* h.send(h.clicks.walk(BLOCK_TILE));
  yield* rpOnTheWay(h, tracker);
}

// Keeps walking to the block, since an earlier click would aim at the 42s's tile and arrive later. A click with a tick of
// the walk left lands on arrival, and a player already there waits for the 42s to step next to them, since a click on a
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
function* spamLastHealers(h: HealerApi): ScriptSteps {
  yield* awaitFortyTwoOnBlock(h);
  const early = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS, { deadline: FORTY_EIGHT_FIRST_CLICK });
  // an earlier click would pull the player off the block
  yield* h.waitUntilTime(FORTY_EIGHT_FIRST_CLICK);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, 1, { deadline: 51.0 });
  const late = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, { deadline: 54.0 });
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, Infinity);
  yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late);
}

// Misses 60.0 either way, so this only ends the wave sooner. Waits off the block for the first of the late healers and
// clicks once it's close, then steps a tile north for the second unless the first is chasing the player. The second's
// first food lands within 5 ticks of its spawn, which keeps its poison timing.
function* spamLateHealers(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(SPAWN_APPROACH));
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

function* killLastHealers(h: HealerApi): ScriptSteps {
  yield* h.waitUntilTime(LATE_SPAWN_CHECK);
  const onTime = h.game.healer(FORTY_TWO_SECOND) !== undefined;
  yield* onTime ? spamLastHealers(h) : spamLateHealers(h);
}

function* playWave(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* stockFirstCall(h);
  yield* feedFirstCall(h);
  callRp(h);
  yield* returnWithSecondCall(h, tracker);
  yield* killLastHealers(h);
  yield* killLeftovers(h);
}

/**
 * The healer's half of the 60s wave 6, with the code 3(18)-5-3-4 // 0-0-0-0-10-12, or 4-5-3-4 with a tofu first call. Two takes and a Stock-Up leave 15 of
 * the first call. Three takes and a Stock-Up leave at least 22 of the second, with other food for rps after the call
 * changes. A restock that gets back after 46.8 can't end the wave by 60.0.
 */
export default healerScript({
  id: "w6-60s-healer",
  name: "W6 60s healer",
  role: "healer",
  waves: [6],
  codes: [{ text: "W6 2x (42 48)\n3(18)/4 5 3 4\n3x left click restock\n0 0 0 0 10 12", end: 60.0 }],
  *run(h) {
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), playWave(h, tracker));
  },
});
