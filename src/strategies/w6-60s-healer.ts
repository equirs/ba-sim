import {
  chebyshev,
  healerScript,
  sameTile,
  tile,
  type HealerApi,
  type PoisonFood,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { lastFreshSpawnClick, leaveForFreshSpawn, soonest } from "ba-sim/strats";

const AT_DISPENSER = tile(35, 15);
const BESIDE_NORTH_FOOD = tile(46, 36);
// body blocks the 42s healer here, once the defender steps out to repair
const BLOCK_TILE = tile(46, 39);
const SPAWN_APPROACH = tile(45, 41);
const AWAIT_TWENTY_FOUR = tile(43, 43);
const NORTH_OF_BLOCK = tile(46, 38);
const POISON_FOODS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];

const SIX_SECOND = 1;
const TWELVE_SECOND = 2;
const EIGHTEEN_SECOND = 3;
const TWENTY_FOUR_SECOND = 4;
const FORTY_TWO_SECOND = 5;
const FORTY_EIGHT_SECOND = 6;
const TICK = 0.6;
// the 6s's last food has to land at or after 18.0
const SIX_SECOND_LAST_CLICK = 17.4;
const SIX_SECOND_FOODS = 3;
const TWELVE_SECOND_FOODS = 5;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const EIGHTEEN_SECOND_FOODS = 3;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;
const TWENTY_FOUR_SECOND_FOODS = 4;
// the first restock food lands 2 ticks after this, at 37.8, the latest that leaves time to apply 10 then 12 food
const LATEST_DISPENSER_ARRIVAL = 36.6;
const FORTY_TWO_FOODS = 10;
const FORTY_TWO_FIRST_CLICK = 44.4;
const FORTY_EIGHT_FIRST_CLICK = 50.4;
// the 42s has spawned by this time unless the last two healers are running a spawn late, at 48.0 and 54.0
const LATE_SPAWN_CHECK = 42.6;
const LATE_SPAWN_REACH = 2;
const LATE_SPAWN_STEP_CLICK = 53.4;
const LATE_SPAWN_SECOND_CLICK = 55.2;
const LATE_SPAWN_SPAM_TILE = tile(45, 42);

function isLiving(h: HealerApi, id: number): boolean {
  return h.game.healers.some((healer) => healer.id === id && !healer.dying);
}

// healers spawn in id order, so a missing id above the spawn count hasn't spawned yet
function hasDied(h: HealerApi, id: number): boolean {
  const living = h.game.healers.filter((healer) => !healer.dying).length;
  return id <= h.game.healersKilled + living && !isLiving(h, id);
}

function foodsEaten(h: HealerApi, id: number): number {
  return h.game.healers.find((healer) => healer.id === id)?.foodsEaten ?? 0;
}

// the last time the player can click to leave and still reach the dispenser by the latest arrival, at 2 tiles a tick
function leaveForRestockBy(h: HealerApi): number {
  const runTicks = Math.ceil(chebyshev(h.me.position, AT_DISPENSER) / 2);
  return LATEST_DISPENSER_ARRIVAL - runTicks * TICK;
}

// Clicks the healer each tick until it eats the foods, it dies or the deadline passes, and returns how many it ate. The
// player holds position for a healer that hasn't spawned. A pending food can land on the last healer clicked instead,
// so this counts what the healer ate, not what left the inventory.
function* feedUpTo(h: HealerApi, id: number, foods: number, deadline: number | (() => number)): ScriptSteps<number> {
  const food = h.game.poisonCall;
  const start = foodsEaten(h, id);
  const landed = () => foodsEaten(h, id) - start;
  // half a tick of margin, since times are floats and the deadline falls on a tick
  const open = () => h.time < (typeof deadline === "number" ? deadline : deadline() - TICK / 2);
  while (landed() < foods && open() && h.game.poisonCall === food && !hasDied(h, id)) {
    yield* isLiving(h, id) ? h.send(h.clicks.feed(id, food)) : h.wait();
  }
  return Math.max(landed(), 0);
}

// stays beside the healer's next tile until the click, so the food lands on its first tick
function* followUntil(h: HealerApi, id: number, click: number, leaveBy: () => number): ScriptSteps {
  while (h.time < Math.min(click, leaveBy() - TICK / 2)) {
    const healer = h.game.healers.find((candidate) => candidate.id === id);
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

// feeds whoever is left, which the restock's other food covers on the third call
function* killLeftovers(h: HealerApi): ScriptSteps {
  for (;;) {
    const [healer] = h.game.healers.filter((candidate) => !candidate.dying);
    if (healer === undefined || h.me.count(h.game.poisonCall) === 0) {
      return;
    }
    yield* feedUpTo(h, healer.id, 1, Infinity);
  }
}

// frees the slots of food the second call doesn't use, so the restock holds enough of it
function* destroyOtherFood(h: HealerApi): ScriptSteps {
  for (const food of POISON_FOODS.filter((kind) => kind !== h.game.poisonCall)) {
    // destroying deletes the first food of the kind, so clicks on the last slot keep landing
    const slot = h.me.inventory.lastIndexOf(food);
    if (slot !== -1) {
      yield* h.send(...Array.from({ length: h.me.count(food) }, () => ({ type: "destroy", slot }) as const));
    }
  }
}

// Three takes and a Stock-Up, with the first clicked on the way. A click on the tick the first take lands is lost, so
// the next click waits for the food.
function* restock(h: HealerApi): ScriptSteps {
  const food = h.game.poisonCall;
  yield* h.send(h.clicks.takePoison(food));
  yield* h.waitUntilOn(AT_DISPENSER);
  yield* h.wait();
  yield* h.wait();
  yield* h.send(h.clicks.takePoison(food));
  yield* h.send(h.clicks.takePoison(food));
  yield* h.send(h.clicks.stockPoison());
}

function* stockFirstCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(AT_DISPENSER));
  yield* h.waitUntilTime(1.2);
  yield* h.takePoison(h.game.poisonCall);
  yield* h.takePoison(h.game.poisonCall);
  yield* h.stockPoison();
}

// Foods on the 6s and 12s bring out the 42s and 48s on time, so these come before the rest of the 18s's and 24s's.
function* feedSixAndTwelve(h: HealerApi, leaveBy: () => number): ScriptSteps {
  yield* feedUpTo(h, SIX_SECOND, SIX_SECOND_FOODS - foodsEaten(h, SIX_SECOND), leaveBy);
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS - foodsEaten(h, TWELVE_SECOND), leaveBy);
}

function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(BESIDE_NORTH_FOOD));
  yield* h.waitUntilTime(9.0);
  yield* h.send(h.clicks.walk(BLOCK_TILE));
  yield* h.waitUntilTime(10.2);
  yield* feedUpTo(h, SIX_SECOND, 2, 12.0);
  yield* h.send(h.clicks.walk(SPAWN_APPROACH));
  yield* h.waitUntilTime(13.2);
  const leaveForEighteen = soonest(() => leaveForFreshSpawn(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_SPAWN));
  yield* feedUpTo(h, TWELVE_SECOND, TWELVE_SECOND_FOODS, () => Math.min(SIX_SECOND_LAST_CLICK, leaveForEighteen()));
  yield* followUntil(h, SIX_SECOND, SIX_SECOND_LAST_CLICK, leaveForEighteen);
  yield* feedSixAndTwelve(h, leaveForEighteen);
  yield* feedEighteenSecond(h);
  yield* h.waitUntilTime(TWENTY_FOUR_SECOND_SPAWN);
  yield* feedTwentyFourSecond(h);
}

// the first food has to land in its window, and a last food at or after 21.0 kills it by 60.0 even if it wanders
function* feedEighteenSecond(h: HealerApi): ScriptSteps {
  const leaveForTwentyFour = soonest(() => leaveForFreshSpawn(h, TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_SPAWN));
  const first = yield* feedUpTo(h, EIGHTEEN_SECOND, 1, lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN));
  yield* feedSixAndTwelve(h, leaveForTwentyFour);
  const second = yield* feedUpTo(h, EIGHTEEN_SECOND, 1, 21.0);
  yield* h.waitUntilTime(20.4);
  yield* feedUpTo(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - first - second, leaveForTwentyFour);
  if (h.time < TWENTY_FOUR_SECOND_SPAWN - TICK) {
    yield* h.send(h.clicks.walk(AWAIT_TWENTY_FOUR));
  }
}

function* feedTwentyFourSecond(h: HealerApi): ScriptSteps {
  const leaveBy = () => leaveForRestockBy(h);
  const first = yield* feedUpTo(
    h,
    TWENTY_FOUR_SECOND,
    1,
    Math.min(lastFreshSpawnClick(TWENTY_FOUR_SECOND_SPAWN), leaveBy()),
  );
  yield* feedSixAndTwelve(h, leaveBy);
  yield* feedUpTo(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), leaveBy);
  yield* feedUpTo(h, TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_FOODS - first, leaveBy);
}

function* returnWithSecondCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(AT_DISPENSER));
  yield* h.waitUntilTime(30.6);
  yield* destroyOtherFood(h);
  yield* restock(h);
  yield* h.send(h.clicks.walk(NORTH_OF_BLOCK));
  yield* h.waitUntilTime(40.2);
  yield* h.send(h.clicks.walk(BLOCK_TILE));
}

// Holds the block for the 42s and 48s, whatever else is alive. Rps wait until they're dead or the call has changed,
// which the main's extend can hold past 60.6.
function* spamLastHealers(h: HealerApi): ScriptSteps {
  // goes out before the step onto the block, since a click on arrival would pull the player off it to a diagonal healer
  yield* h.waitUntilTime(FORTY_TWO_FIRST_CLICK);
  const early = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS, FORTY_EIGHT_FIRST_CLICK);
  // an earlier click would pull the player off the block
  yield* h.waitUntilTime(FORTY_EIGHT_FIRST_CLICK);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, 1, 51.0);
  const late = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, 54.0);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, Infinity, Infinity);
  yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late, Infinity);
}

// Misses 60.0 either way, so this only ends the wave sooner. Waits off the block for the first of the late healers and
// clicks once it's close, then steps a tile north for the second unless the first is chasing the player. The second's
// first food lands within 5 ticks of its spawn, which keeps its poison timing.
function* spamLateHealers(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(SPAWN_APPROACH));
  const firstOf = () => h.game.healers.find((healer) => healer.id === FORTY_TWO_SECOND);
  const isClose = () => {
    const first = firstOf();
    return first !== undefined && chebyshev(first.position, h.me.position) <= LATE_SPAWN_REACH;
  };
  yield* h.waitUntil(() => isClose() || h.time >= LATE_SPAWN_STEP_CLICK);
  const early = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS, LATE_SPAWN_STEP_CLICK);
  const target = firstOf()?.target;
  if (target?.kind !== "player" || !sameTile(target.position, h.me.position)) {
    yield* h.send(h.clicks.walk(LATE_SPAWN_SPAM_TILE));
  }
  const late = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, LATE_SPAWN_SECOND_CLICK);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, Infinity, Infinity);
  yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late, Infinity);
}

function* killLastHealers(h: HealerApi): ScriptSteps {
  yield* h.waitUntilTime(LATE_SPAWN_CHECK);
  const onTime = h.game.healers.some((healer) => healer.id === FORTY_TWO_SECOND);
  yield* onTime ? spamLastHealers(h) : spamLateHealers(h);
}

/**
 * The healer's half of the 60s wave 6, with the code 3(18)-5-3-4 // 0-0-0-0-10-12. Two takes and a Stock-Up leave 15 of
 * the first call. Three takes and a Stock-Up leave at least 22 of the second, with other food for rps after the call
 * changes. A restock that gets back after 46.8 can't end the wave by 60.0.
 */
export default healerScript({
  id: "w6-60s-healer",
  name: "60s healer",
  role: "healer",
  waves: [6],
  *run(h) {
    yield* stockFirstCall(h);
    yield* feedFirstCall(h);
    yield* returnWithSecondCall(h);
    yield* killLastHealers(h);
    yield* killLeftovers(h);
  },
});
