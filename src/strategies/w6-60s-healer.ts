import { healerScript, sameTile, tile, type HealerApi, type PoisonFood, type ScriptSteps, type Tile } from "ba-sim";

const AT_DISPENSER = tile(35, 15);
const BESIDE_NORTH_FOOD = tile(46, 36);
// body blocks the 42s healer here, once the defender steps out to repair
const BLOCK_TILE = tile(46, 39);
const SPAWN_APPROACH = tile(45, 41);
const NEXT_TO_SPAWN = tile(43, 44);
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
const SIX_SECOND_DEADLINE = 19.2;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;
// the last click for the 24s, since a later restock can't get back in time for the 42s
const LEAVE_FOR_RESTOCK = 27.6;
const FORTY_TWO_FOODS = 10;
const FORTY_EIGHT_FIRST_CLICK = 50.4;

function isLiving(h: HealerApi, id: number): boolean {
  return h.game.healers.some((healer) => healer.id === id && !healer.dying);
}

// healers spawn in id order, so a missing id above the spawn count hasn't spawned yet
function hasDied(h: HealerApi, id: number): boolean {
  const living = h.game.healers.filter((healer) => !healer.dying).length;
  return id <= h.game.healersKilled + living && !isLiving(h, id);
}

// Clicks the healer each tick until the foods land, it dies or the deadline passes, and returns how many landed. The
// player holds position for a healer that hasn't spawned.
function* feedUpTo(h: HealerApi, id: number, foods: number, deadline: number): ScriptSteps<number> {
  const food = h.game.poisonCall;
  const start = h.me.count(food);
  const landed = () => start - h.me.count(food);
  while (landed() < foods && h.time < deadline && h.game.poisonCall === food && !hasDied(h, id)) {
    yield* isLiving(h, id) ? h.send(h.clicks.feed(id, food)) : h.wait();
  }
  return landed();
}

// stays beside the healer's next tile until the click, so the food lands on its first tick
function* followUntil(h: HealerApi, id: number, click: number): ScriptSteps {
  while (h.time < click) {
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

// Three takes and a Stock-Up, clicked on the way and then each tick. A click while a take is pending lands with it, so
// this leaves a tick sooner than waiting for each one.
function* restock(h: HealerApi): ScriptSteps {
  const food = h.game.poisonCall;
  yield* h.send(h.clicks.takePoison(food));
  yield* h.waitUntilOn(AT_DISPENSER);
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

function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(BESIDE_NORTH_FOOD));
  yield* h.waitUntilTime(9.0);
  yield* h.send(h.clicks.walk(BLOCK_TILE));
  yield* h.waitUntilTime(10.2);
  yield* feedUpTo(h, SIX_SECOND, 2, 12.0);
  yield* h.waitUntilTime(12.0);
  yield* h.send(h.clicks.walk(SPAWN_APPROACH));
  yield* h.waitUntilTime(13.2);
  yield* feedUpTo(h, TWELVE_SECOND, 5, 16.8);
  yield* followUntil(h, SIX_SECOND, SIX_SECOND_LAST_CLICK);
  yield* feedUpTo(h, SIX_SECOND, 1, SIX_SECOND_DEADLINE);
  yield* feedEighteenSecond(h);
  yield* h.waitUntilTime(TWENTY_FOUR_SECOND_SPAWN);
  yield* feedUpTo(h, TWENTY_FOUR_SECOND, 4, LEAVE_FOR_RESTOCK);
}

// the first food has to land before 21.0, and a last food at or after that kills it by 60.0 even if it wanders
function* feedEighteenSecond(h: HealerApi): ScriptSteps {
  const foods = yield* feedUpTo(h, EIGHTEEN_SECOND, 2, 21.0);
  yield* h.waitUntilTime(20.4);
  yield* feedUpTo(h, EIGHTEEN_SECOND, 3 - foods, TWENTY_FOUR_SECOND_SPAWN);
  if (h.time < TWENTY_FOUR_SECOND_SPAWN - TICK) {
    yield* h.send(h.clicks.walk(NEXT_TO_SPAWN));
  }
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
  yield* h.waitUntilTime(45.0);
  const early = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS, FORTY_EIGHT_FIRST_CLICK);
  // an earlier click would pull the player off the block
  yield* h.waitUntilTime(FORTY_EIGHT_FIRST_CLICK);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, 1, 51.0);
  const late = yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early, 54.0);
  yield* feedUpTo(h, FORTY_EIGHT_SECOND, Infinity, Infinity);
  yield* feedUpTo(h, FORTY_TWO_SECOND, FORTY_TWO_FOODS - early - late, Infinity);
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
    yield* spamLastHealers(h);
    yield* killLeftovers(h);
  },
});
