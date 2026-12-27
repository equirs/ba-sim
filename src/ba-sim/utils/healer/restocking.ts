import type { Command, HealerApi, HealerView, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { HEALER_DISPENSER } from "../../tiles";
import { POISON_FOODS } from "../calls/unheard-calls";
import { destroyOtherFood } from "./healers";
import type { RegCode } from "./reg-healer";
import { TICK } from "../../core/time";
import { SECOND_CALL_CHANGE } from "../../mechanics";

// a Take-X click on the healer machine gives this many
const TAKE_FOODS = 5;
// the reg code's restock, which keeps 4 of one food
const RESTOCKED = 14;
const KEPT_FOR_RESTOCK = 4;

/** Destroys the food until the player holds `kept` of it, without interrupting an action they're walking to. */
export function* destroyDownTo(h: HealerApi, food: PoisonFood, kept: number): ScriptSteps {
  const extra = h.me.count(food) - kept;
  // destroying removes the first food of the kind, so clicks on the last slot keep landing
  const slot = h.me.inventory.lastIndexOf(food);
  if (extra > 0 && slot !== -1) {
    yield* h.send(...Array.from({ length: extra }, () => ({ type: "destroy", slot }) as const), ...h.clicks.again());
  }
}

/**
 * Destroys all food, so a restock before a call change leaves only what's taken of the new call and a Stock-Up mix.
 *
 * @category Stocking
 */
export function* destroyAllFood(h: HealerApi): ScriptSteps {
  for (const food of POISON_FOODS) {
    yield* destroyDownTo(h, food, 0);
  }
}

/**
 * Destroys the healer's vial to free its slot. Destroy opens a confirm, and Yes destroys the vial on the next tick.
 *
 * @category Stocking
 */
export function* destroyVial(h: HealerApi): ScriptSteps {
  const slot = h.me.inventory.indexOf("vial");
  if (slot !== -1) {
    yield* h.send({ type: "destroy", slot }, ...h.clicks.again());
    yield* h.send(h.clicks.confirmDestroy());
  }
}

/**
 * Takes the food in fives until `stocked` slots are left, then stocks up, which fills those with each food in turn,
 * e.g. for after the next call change.
 *
 * @category Stocking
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
 * Waits for the call to change from `previous`, takes the new food `takes` times and stocks up, e.g. for a "4x left
 * click restock". The Stock-Up leaves a few of each food in case the call changes again. The player should already be
 * at the dispenser. Destroys all leftover food first, except that 5 of the new call stand in for a take if the player
 * holds that many, so they end up with the same food.
 *
 * @category Stocking
 */
export function* takeOnCallChange(h: HealerApi, previous: PoisonFood, takes: number): ScriptSteps {
  const changed = () => h.heard !== null && h.heard !== previous;
  yield* changed() ? destroyOtherFood(h) : destroyAllFood(h);
  yield* h.waitUntil(changed, Infinity);
  const call = yield* h.hearCall();
  const kept = keptOfCall(h, call);
  yield* destroyDownTo(h, call, kept);
  for (let take = kept / TAKE_FOODS; take < takes; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

// how much of the new call to keep, where 5 stand in for a take
function keptOfCall(h: HealerApi, call: PoisonFood): number {
  return h.me.count(call) >= TAKE_FOODS ? TAKE_FOODS : 0;
}

/**
 * Runs the steps back to the dispenser while destroying leftover food, before a {@link takeOnCallChange}. If the player
 * gets back before the call changes, all of it goes. Otherwise, they keep 5 of any food that could be called.
 *
 * @category Stocking
 */
export function* destroyOnTheWayBack(h: HealerApi, previous: PoisonFood, steps: ScriptSteps): ScriptSteps {
  // read the change ahead of time, since the player only hears the new call a tick after it
  const change = h.game.nextCallChange;
  let next = steps.next();
  while (next.done !== true) {
    const destroys = destroysOnTheWay(h, previous, change);
    const commands = destroys.length === 0 ? next.value : [...destroys, ...h.clicks.again(), ...next.value];
    next = steps.next(yield commands);
  }
}

// the clicks that destroy one kind of leftover food that the restock has no use for
function destroysOnTheWay(h: HealerApi, previous: PoisonFood, change: number): Command[] {
  const ticksBack = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2);
  const early = h.game.tick + ticksBack < change;
  // Until a late player hears the new call, it could be either of the other foods. No call is heard on the tick it
  // changes.
  const unheard = h.heard === null || h.heard === previous;
  const mayBeCalled = (food: PoisonFood) => !early && food !== previous && (unheard || food === h.heard);
  for (const food of POISON_FOODS) {
    const extra = h.me.count(food) - (mayBeCalled(food) ? keptOfCall(h, food) : 0);
    if (extra > 0) {
      const slot = h.me.inventory.lastIndexOf(food);
      return Array.from({ length: extra }, () => ({ type: "destroy", slot }) as const);
    }
  }
  return [];
}

/**
 * Destroys all but the heard food, then takes more of it until the player holds `full`, up to `mostTakes` times.
 *
 * @category Stocking
 */
export function* restockCalledFood(h: HealerApi, full: number, mostTakes = Infinity): ScriptSteps {
  yield* destroyOtherFood(h);
  const call = yield* h.hearCall();
  for (let takes = 0; takes < mostTakes && h.me.count(call) < full; takes++) {
    yield* h.takePoison(call);
  }
}

/**
 * Restocks `full` of each food the next call can be, which clears the called food out of the inventory. The player
 * keeps `kept` of the uncalled food they have most of and takes more of it first, then takes the other. Once the call
 * changes, stops when they have `full` of the new call.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { destroyVial, restockNextCallFoods } from "ba-sim/utils/healer";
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
 *
 * @category Stocking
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

// how many times to take the called food before a Stock-Up fills the rest
const LATE_TAKES = 2;

// whether the player, running 2 tiles a tick, reaches the dispenser after the last call comes
function arrivesAfterCallChange(h: HealerApi): boolean {
  const ticks = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2);
  return h.time + ticks * TICK > SECOND_CALL_CHANGE + TICK / 2;
}

// waits for the last call, destroys the other foods, takes the called food twice and stocks up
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
 * Restocks 14 of each food the last call can be, like {@link restockLastCall}. With `late`, the player waits for the
 * last call and fills up on its food, e.g. to catch up a reserve that's short on foods after the change.
 *
 * @category Stocking
 */
export function* restockRegLastCall(
  h: HealerApi,
  secondCall: PoisonFood,
  { restockVia }: RegCode,
  late = false,
): ScriptSteps {
  // with the horn alched, 14 of each food needs every slot, including the vial's
  const restock = { full: RESTOCKED, kept: KEPT_FOR_RESTOCK, via: restockVia, alched: true, late };
  yield* restockLastCall(h, secondCall, restock);
}

/**
 * How a healer player restocks for the last call.
 *
 * @category Stocking
 */
export interface LastCallRestock {
  /** How many to take of each food the last call can be. */
  readonly full: number;
  /** How many to keep of the uncalled food the player has most of. */
  readonly kept: number;
  /** A tile to walk through on the way to the dispenser, if the player starts north of it. */
  readonly via?: Tile | undefined;
  /** Whether the horn was alched, which frees the vial's slot to destroy. */
  readonly alched?: boolean;
  /**
   * Whether to wait for the last call and fill up on its food, as the player does when they arrive after the change.
   */
  readonly late?: boolean;
}

/**
 * Restocks `full` of each food the last call can be. A healer player who reaches the dispenser after the last call only
 * keeps that call's food, takes it twice and stocks up.
 *
 * @category Stocking
 */
export function* restockLastCall(
  h: HealerApi,
  secondCall: PoisonFood,
  { full, kept, via, alched = false, late = false }: LastCallRestock,
): ScriptSteps {
  if (via !== undefined && h.me.position.y >= via.y) {
    yield* h.walkTo(via);
  }
  yield* h.startWalking(HEALER_DISPENSER);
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
// how far west the player goes before heading for the dispenser
const WEST_TO_X = 39;

/**
 * Returns the tile to click on the way to the dispenser from the east trap. The route runs 2 tiles south a tick and as
 * far west as the run allows. It goes down the east cannon's east side, then to x = 39, out of sight of the healers by
 * the trap, then to the dispenser. The tile is the farthest one whose path keeps to the route, since players click far
 * ahead rather than every 2 tiles.
 *
 * @category Restock routing
 */
export function restockStep(h: HealerApi): Tile {
  const way = restockWay(h.me.position);
  const candidates = [HEALER_DISPENSER, ...[...way].reverse()];
  const far = candidates.find((to) => keepsToTheWay(way, h.previewLandings(h.clicks.walk(to))));
  return far ?? nextRestockStep(h);
}

// the farthest west that a step from the tile goes: along the cannon's east side, else to x = 39
function westmost({ x, y }: Tile): number {
  return x > CANNON_EAST_X && y - 2 >= CANNON_SOUTH_Y ? CANNON_EAST_X + 1 : WEST_TO_X;
}

// whether the route heads straight for the dispenser from the tile
function pastTheWay({ x, y }: Tile): boolean {
  return x <= WEST_TO_X || y - 2 <= HEALER_DISPENSER.y;
}

// the route's next tile a tick away, ignoring walls: 2 south, and up to 2 west
function wayStep(at: Tile): Tile {
  return tile(Math.min(at.x, Math.max(at.x - 2, westmost(at))), at.y - 2);
}

// the route's tiles a tick apart, ignoring walls, until it heads straight for the dispenser
function restockWay(from: Tile): Tile[] {
  const way: Tile[] = [];
  for (let at = from; !pastTheWay(at); way.push(at)) {
    at = wayStep(at);
  }
  return way;
}

// whether each landing is on the route's tile for its tick, until the route heads straight for the dispenser
function keepsToTheWay(way: readonly Tile[], landings: readonly Tile[]): boolean {
  return landings.length > 0 && landings.every((landing, i) => i >= way.length || chebyshev(landing, way[i]!) <= 0);
}

// the route's next tile a tick away, as far west as walls allow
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

// how many ticks of the walk to the dispenser to check for healers' sight
const SIGHT_TICKS = 6;

/**
 * Returns whether any of the watched healers would see the player on the next ticks of a straight walk to the
 * dispenser.
 */
export function seenOnTheWay(h: HealerApi, watched: (healer: HealerView) => boolean): boolean {
  const watching = h.game.healers.filter((healer) => !healer.dying && !healer.zombie && watched(healer));
  const landings = h.previewLandings(h.clicks.walk(HEALER_DISPENSER)).slice(0, SIGHT_TICKS);
  return landings.some((at) => watching.some(({ position }) => h.game.npcCanSee(position, at)));
}
