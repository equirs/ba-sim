import type { DefenderApi, Food, ItemView, RunnerView, ScriptSteps, Tile } from "../../../core/api";
import { chebyshev, sameTile, tile } from "../../../core/tile";
import { FOODS } from "./foods";
import { grabLogs } from "./logs";

/**
 * The tiles a leftover runner cleanup uses.
 *
 * @category Leftover runners
 */
export interface LeftoverTiles {
  // where the repair's logs spawn
  readonly logs: Tile;
  // where food draws a runner that spawns again toward the trap food
  readonly mainstack: Tile;
  readonly trapFood: Tile;
}

// how long to wait for a dropped food to kill before dropping another
export const RECOVERY_TICKS = 25;
// food this close to the trap food can draw runners off it, since they take the first food in zone order
const CLEAR_RADIUS = 5;
// south of the zones around the trap, where a runner rolls on south toward the cave and escapes
const ESCAPE_BAND_TOP = 23;
// a runner this long down there without escaping is stuck short of the cave
const LINGER_TICKS = 50;
// the call food carried for the trap food, the mainstack and a spare
const READY_FOOD = 4;
// a runner standing still this long short of its food is stuck behind something, e.g. a wave 10 crater
const STUCK_TICKS = 10;
// a dispenser take, and the slots kept free for taking food back
const STOCK_FOODS = 5;
const FREE_SLOTS = 4;
// a dying runner spends its trap charge about 5 ticks after eating, so others eating by then die on the same charge
const MULTIKILL_TICKS = 4;

/**
 * Tells runners far enough south that they roll on toward the cave and escape from those that linger there, e.g. in a
 * wave 10 pocket.
 */
export class EscapeWatch {
  readonly #enteredOn = new Map<number, number>();

  constructor(private readonly d: DefenderApi) {}

  /** Notes when each runner in view entered the far south. */
  update(): void {
    const south = this.d.game.runners.filter(farSouth).map(({ sighting }) => sighting);
    [...this.#enteredOn.keys()]
      .filter((sighting) => !south.includes(sighting))
      .forEach((s) => this.#enteredOn.delete(s));
    south.filter((sighting) => !this.#enteredOn.has(sighting)).forEach((s) => this.#enteredOn.set(s, this.d.game.tick));
  }

  readonly escapes = (runner: RunnerView): boolean => {
    const entered = this.#enteredOn.get(runner.sighting) ?? this.d.game.tick;
    return farSouth(runner) && this.d.game.tick - entered < LINGER_TICKS;
  };
}

function farSouth({ position }: RunnerView): boolean {
  return position.y <= ESCAPE_BAND_TOP;
}

/** Returns whether the runner stood still a while short of its food, e.g. behind a wave 10 crater. */
export function isStuck({ dying, target, position, ticksStandingStill }: RunnerView): boolean {
  return !dying && target !== null && !sameTile(position, target.tile) && ticksStandingStill >= STUCK_TICKS;
}

/**
 * Returns a runner stuck since the tick or longer, which leaves out runners the defender held off the trap food until
 * then.
 */
export function stuckSince(d: DefenderApi, since: number): RunnerView | undefined {
  return d.game.tick - since >= STUCK_TICKS ? d.game.runners.find(isStuck) : undefined;
}

/** Takes the food near the trap food that isn't the call, e.g. a lure's bad food, which sends a runner away. */
export function* clearOtherFood(d: DefenderApi, trapFood: Tile): ScriptSteps {
  const call = yield* d.hearCall();
  for (let food = otherFood(d, call, trapFood); food !== undefined; food = otherFood(d, call, trapFood)) {
    const tick = d.game.tick;
    yield* d.take(food.tile, food.kind);
    if (d.game.tick === tick || d.game.groundAt(food.tile).some(({ kind }) => kind === food.kind)) {
      // can't reach it
      return;
    }
  }
}

function otherFood(d: DefenderApi, call: Food, trapFood: Tile): ItemView | undefined {
  const near: ItemView[] = [];
  for (let dx = -CLEAR_RADIUS; dx <= CLEAR_RADIUS; dx++) {
    for (let dy = -CLEAR_RADIUS; dy <= CLEAR_RADIUS; dy++) {
      near.push(...d.game.groundAt(tile(trapFood.x + dx, trapFood.y + dy)));
    }
  }
  return near.find(({ kind }) => kind !== call && (FOODS as readonly string[]).includes(kind));
}

/**
 * Takes back the food on the tile a stuck runner targets, so it loses it and moves on, then waits for it to move. A full
 * inventory first leaves spare food on the mainstack.
 */
export function* unstick(d: DefenderApi, { tile: at }: ItemView, mainstack: Tile): ScriptSteps {
  d.note("took back food a runner was stuck on");
  const foods = () => d.game.groundAt(at).filter(({ kind }) => (FOODS as readonly string[]).includes(kind));
  const room = foods().length - freeSlots(d);
  if (room > 0) {
    const spare = [...FOODS].sort((a, b) => d.me.count(b) - d.me.count(a))[0]!;
    yield* d.walkTo(mainstack);
    yield* d.drop(Math.min(room, d.me.count(spare)), spare);
  }
  for (let left = foods(); left.length > 0; left = foods()) {
    const tick = d.game.tick;
    yield* d.take(at, left[0]!.kind as Food);
    if (d.game.tick === tick || foods().length === left.length) {
      // can't reach it
      return;
    }
  }
  yield* d.waitUntil(() => !d.game.runners.some(isStuck), RECOVERY_TICKS);
}

function freeSlots(d: DefenderApi): number {
  return d.me.inventory.filter((item) => item === null).length;
}

/**
 * Returns whether every runner in view walks to the trap food while the defender lacks logs, or lacks food for runners
 * out of view.
 */
export function fetchDue(d: DefenderApi, trapFood: Tile, { escapes }: EscapeWatch): boolean {
  const living = d.game.runners.filter((r) => !r.dying && !escapes(r));
  const toTrapFood = ({ target }: RunnerView) => target !== null && sameTile(target.tile, trapFood);
  const unseen = d.game.runners.filter(({ deathCounted }) => !deathCounted).length < d.game.runnersLeft;
  return living.length > 0 && living.every(toTrapFood) && (needsLogs(d, trapFood) || (unseen && lowOnFood(d)));
}

// whether the trap can't kill every runner left and the defender has no logs to repair it
function needsLogs(d: DefenderApi, trapFood: Tile): boolean {
  const short = d.game.runnersLeft > d.game.traps.east.charges;
  return d.me.count("logs") === 0 && short && !multikillsAll(d, trapFood);
}

// whether every runner left is in view and eats the trap food close enough together to die on the trap's last charge
function multikillsAll(d: DefenderApi, trapFood: Tile): boolean {
  const counted = d.game.runners.filter(({ deathCounted }) => !deathCounted);
  if (d.game.traps.east.charges === 0 || counted.length < d.game.runnersLeft) {
    return false;
  }
  // a dying runner ate as many ticks ago as it has stood still
  const eatsIn = counted.map(({ dying, ticksStandingStill, target, position }) => {
    if (dying) {
      return -ticksStandingStill;
    }
    return target !== null && sameTile(target.tile, trapFood) ? chebyshev(position, trapFood) : Infinity;
  });
  return Math.max(...eatsIn) - Math.min(...eatsIn) <= MULTIKILL_TICKS;
}

// short of the call, or out of a food the next call could ask for, with room to take more and keep slots free
function lowOnFood(d: DefenderApi): boolean {
  const low = (d.heard !== null && d.me.count(d.heard) < READY_FOOD) || FOODS.some((food) => d.me.count(food) === 0);
  return low && freeSlots(d) >= STOCK_FOODS + FREE_SLOTS;
}

/** Fetches logs when the trap can't kill every runner left, and food when low. */
export function* fetchAhead(d: DefenderApi, { logs, trapFood }: LeftoverTiles): ScriptSteps {
  if (needsLogs(d, trapFood)) {
    yield* grabLogs(d, logs);
  }
  if (lowOnFood(d)) {
    yield* d.stock();
  }
}

/** Returns whether the runner is within the sniff distance of the tile. */
export function within(runner: RunnerView, at: Tile, sniff: number): boolean {
  return chebyshev(runner.position, at) <= sniff;
}
