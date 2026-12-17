import type { HealerApi, HealerView, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { HEALER_DISPENSER } from "../../tiles";
import { destroyOtherFood } from "./healers";
import type { RegCode } from "./reg-healer";
import { TICK } from "../../core/time";

export const POISON_FOODS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];
// a Take-X click on the healer machine gives this many
const TAKE_FOODS = 5;
// the reg code's restock, keeping 4 of one food
const RESTOCKED = 14;
const KEPT_FOR_RESTOCK = 4;

/** Destroys food of the kind until the player holds `kept`, carrying on with any action it walks to. */
export function* destroyDownTo(h: HealerApi, food: PoisonFood, kept: number): ScriptSteps {
  const extra = h.me.count(food) - kept;
  // destroying deletes the first food of the kind, so clicks on the last slot keep landing
  const slot = h.me.inventory.lastIndexOf(food);
  if (extra > 0 && slot !== -1) {
    yield* h.send(...Array.from({ length: extra }, () => ({ type: "destroy", slot }) as const), ...h.clicks.again());
  }
}

/** Destroys every food, so a restock before a call change leaves only the new call's takes and a Stock-Up mix. */
export function* destroyAllFood(h: HealerApi): ScriptSteps {
  for (const food of POISON_FOODS) {
    yield* destroyDownTo(h, food, 0);
  }
}

/** Destroys the healer's vial to free its slot. Destroy opens a confirm, and Yes destroys the vial on the next tick. */
export function* destroyVial(h: HealerApi): ScriptSteps {
  const slot = h.me.inventory.indexOf("vial");
  if (slot !== -1) {
    yield* h.send({ type: "destroy", slot }, ...h.clicks.again());
    yield* h.send(h.clicks.confirmDestroy());
  }
}

/**
 * Takes the food in fives until `stocked` slots are left, then stocks those, which fills them with each food in turn,
 * e.g. for food after the next call change.
 */
export function* takeThenStock(h: HealerApi, food: PoisonFood, stocked = 0): ScriptSteps {
  const free = () => h.me.inventory.filter((slot) => slot === null).length;
  while (free() > stocked) {
    yield* h.takePoison(food);
  }
  if (free() > 0) {
    yield* h.stockPoison();
  }
}

/**
 * Destroys every food, or all but the new call's once it came, then waits for the call to change from `previous`. Takes
 * the new call `takes` times and stocks up, which leaves a few of each food in case it changes again (user, e.g. a "4x
 * left click restock"). The player stands at the dispenser.
 */
export function* takeOnCallChange(h: HealerApi, previous: PoisonFood, takes: number): ScriptSteps {
  const changed = () => h.heard !== null && h.heard !== previous;
  yield* changed() ? destroyOtherFood(h) : destroyAllFood(h);
  yield* h.waitUntil(changed, Infinity);
  const call = yield* h.hearCall();
  for (let take = 0; take < takes; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

/** Takes 10 of the first call's food on 1.2 and 2.4, then stocks on 3.0, a double overstock. */
export function* doubleOverstock(h: HealerApi): ScriptSteps {
  const call = yield* h.hearCall();
  for (const time of [1.2, 2.4]) {
    yield* h.waitUntilTime(time);
    yield* h.takePoison(call);
  }
  yield* h.waitUntilTime(3.0);
  yield* h.stockPoison();
}

/** Destroys all but the heard food, then takes it until the player holds `full`, taking at most `mostTakes` times. */
export function* restockCalledFood(h: HealerApi, full: number, mostTakes = Infinity): ScriptSteps {
  yield* destroyOtherFood(h);
  const call = yield* h.hearCall();
  for (let takes = 0; takes < mostTakes && h.me.count(call) < full; takes++) {
    yield* h.takePoison(call);
  }
}

/**
 * Restocks `full` of each food the next call can be, which frees the inventory of the called food. The player keeps
 * `kept` of the uncalled food it has most of and takes more of it first, then takes the other. Once the call changes,
 * it stops when it has `full` of the new call.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { destroyVial, restockNextCallFoods } from "ba-sim/strats";
 *
 * export default healerScript({
 *   id: "restock",
 *   name: "Restock",
 *   role: "healer",
 *   waves: [10],
 *   *run(h) {
 *     yield* h.waitUntilTime(54.0);
 *     // with the horn alched and the vial destroyed, 4 kept and 2 takes, then 3 takes, fill the inventory
 *     yield* destroyVial(h);
 *     yield* restockNextCallFoods(h, 14, 4);
 *   },
 * });
 * ```
 */
export function* restockNextCallFoods(h: HealerApi, full: number, kept: number): ScriptSteps {
  const call = yield* h.hearCall();
  const [most, other] = POISON_FOODS.filter((food) => food !== call).sort((a, b) => h.me.count(b) - h.me.count(a)) as [
    PoisonFood,
    PoisonFood,
  ];
  yield* destroyDownTo(h, call, 0);
  yield* destroyDownTo(h, other, 0);
  yield* destroyDownTo(h, most, kept);
  const restocked = () => {
    const heard = h.heard;
    return heard !== null && heard !== call && h.me.count(heard) >= full;
  };
  const takes: [PoisonFood, number][] = [
    [most, Math.ceil((full - kept) / TAKE_FOODS)],
    [other, Math.ceil(full / TAKE_FOODS)],
  ];
  for (const [food, count] of takes) {
    for (let take = 0; take < count && !restocked(); take++) {
      yield* h.takePoison(food);
    }
  }
}

// the last call's change, as the healer player hears it
const LAST_CALL_CHANGE = 60.6;
// the takes of the called food before a Stock-Up fills the rest
const LATE_TAKES = 2;

// whether the run to the dispenser, 2 tiles a tick, ends after the last call comes
function arrivesAfterCallChange(h: HealerApi): boolean {
  const ticks = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2);
  return h.time + ticks * TICK > LAST_CALL_CHANGE + TICK / 2;
}

// Destroys the food left once the last call comes, takes its food twice and stocks up (user)
function* restockLate(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== secondCall, Infinity);
  const call = yield* h.hearCall();
  yield* destroyOtherFood(h);
  for (let take = 0; take < LATE_TAKES; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

/**
 * Restocks 14 of each food the last call can be, as {@link restockLastCall} does. With `late`, e.g. a reserve left short
 * of its foods, the player waits for the last call and fills up on its food, to catch the reserve up after the change.
 */
export function* restockRegLastCall(
  h: HealerApi,
  secondCall: PoisonFood,
  { restockVia }: RegCode,
  late = false,
): ScriptSteps {
  // with the horn alched, the vial's slot is the last one 14 of each food needs
  const restock = { full: RESTOCKED, kept: KEPT_FOR_RESTOCK, via: restockVia, alched: true, late };
  yield* restockLastCall(h, secondCall, restock);
}

/** How a healer player restocks for the last call. */
export interface LastCallRestock {
  /** How many of each food the last call can be the player takes. */
  readonly full: number;
  /** How many of the uncalled food the player has most of it keeps. */
  readonly kept: number;
  /** A tile to walk through on the way to the dispenser, when the player starts south of it. */
  readonly via?: Tile | undefined;
  /** Whether the horn was alched, which frees the vial's slot to destroy. */
  readonly alched?: boolean;
  /** Whether the player waits for the last call and fills up on its food, as it does when it arrives after the change. */
  readonly late?: boolean;
}

/**
 * Restocks `full` of each food the last call can be. A healer player who reaches the dispenser after the last call came
 * only keeps that call's food, takes it twice and stocks up.
 */
export function* restockLastCall(
  h: HealerApi,
  secondCall: PoisonFood,
  { full, kept, via, alched = false, late = false }: LastCallRestock,
): ScriptSteps {
  if (via !== undefined && h.me.position.y >= via.y) {
    yield* h.walkTo(via);
  }
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  if (late || h.heard !== secondCall || arrivesAfterCallChange(h)) {
    yield* h.walkTo(HEALER_DISPENSER);
    yield* restockLate(h, secondCall);
    return;
  }
  if (alched) {
    yield* destroyVial(h);
  }
  yield* restockNextCallFoods(h, full, kept);
}

// the east cannon's east wall and south edge
const CANNON_EAST_X = 42;
const CANNON_SOUTH_Y = 30;
// the player heads west no further than this before the dispenser
const WEST_TO_X = 39;

/**
 * Returns the tile to click on the way to the dispenser from by the east trap. The way runs 2 tiles south a tick and as
 * far west as the run allows, down the east cannon's east side and then to x=39, out of sight of the healers by the
 * trap, and from there to the dispenser (user). The tile is the farthest one whose path keeps to the way, as a player clicks far out rather than every 2 tiles
 * (user).
 */
export function restockStep(h: HealerApi): Tile {
  const way = restockWay(h.me.position);
  const candidates = [HEALER_DISPENSER, ...[...way].reverse()];
  const far = candidates.find((to) => keepsToTheWay(way, h.previewLandings(h.clicks.walk(to))));
  return far ?? nextRestockStep(h);
}

// the farthest west a step from the tile goes: the cannon's east side beside it, else x=39
function westmost({ x, y }: Tile): number {
  return x > CANNON_EAST_X && y - 2 >= CANNON_SOUTH_Y ? CANNON_EAST_X + 1 : WEST_TO_X;
}

// whether it heads straight for the dispenser from the tile
function pastTheWay({ x, y }: Tile): boolean {
  return x <= WEST_TO_X || y - 2 <= HEALER_DISPENSER.y;
}

// the way's next tile a tick away without walls: 2 south, and up to 2 west
function wayStep(at: Tile): Tile {
  return tile(Math.min(at.x, Math.max(at.x - 2, westmost(at))), at.y - 2);
}

// the way's tiles a tick apart without walls, up to where it heads straight for the dispenser
function restockWay(from: Tile): Tile[] {
  const way: Tile[] = [];
  for (let at = from; !pastTheWay(at); way.push(at)) {
    at = wayStep(at);
  }
  return way;
}

// Whether each landing is within a tile of the way's tile for its tick, until the way heads straight for the dispenser.
// A tile off it, e.g. where a wall turns the path, keeps the timing.
function keepsToTheWay(way: readonly Tile[], landings: readonly Tile[]): boolean {
  return landings.length > 0 && landings.every((landing, i) => i >= way.length || chebyshev(landing, way[i]!) <= 0);
}

// the way's next tile a tick away, as far west as walls allow
function nextRestockStep(h: HealerApi): Tile {
  const { x, y } = h.me.position;
  if (pastTheWay(h.me.position)) {
    return HEALER_DISPENSER;
  }
  for (const dx of [2, 1, 0]) {
    const to = tile(Math.min(x, Math.max(x - dx, westmost(h.me.position))), y - 2);
    const [landing] = h.previewLandings(h.clicks.walk(to));
    if (landing !== undefined && sameTile(landing, to)) {
      return to;
    }
  }
  return HEALER_DISPENSER;
}

// how many ticks of the walk to the dispenser the healers' sight is checked on
const SIGHT_TICKS = 6;

/** Returns whether any of the watched healers sees the coming ticks of a straight walk to the dispenser. */
export function seenOnTheWay(h: HealerApi, watched: (healer: HealerView) => boolean): boolean {
  const watching = h.game.healers.filter((healer) => !healer.dying && !healer.zombie && watched(healer));
  const landings = h.previewLandings(h.clicks.walk(HEALER_DISPENSER)).slice(0, SIGHT_TICKS);
  return landings.some((at) => watching.some(({ position }) => h.game.npcCanSee(position, at)));
}
