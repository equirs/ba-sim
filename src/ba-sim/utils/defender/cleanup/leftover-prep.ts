import type { DefenderApi, Food, ItemView, RunnerView, ScriptSteps, Tile } from "../../../core/api";
import { chebyshev, sameTile, tile } from "../../../core/tile";
import { grabLogs } from "./logs";
import { FOODS, isFood } from "../../../mechanics";

/**
 * The tiles a leftover runner cleanup uses.
 *
 * @category Leftover runners
 */
export interface LeftoverTiles {
  /** Where the logs for a repair spawn. */
  readonly logs: Tile;
  /** Where to drop food that draws respawned runners toward the trap food. */
  readonly mainstack: Tile;
  readonly trapFood: Tile;
}

// how long to wait for a dropped food to kill before dropping another
export const RECOVERY_TICKS = 25;
// food this close to the trap food can draw runners away from it, since they pick food by zone order first
const CLEAR_RADIUS = 5;
// south of the zones around the trap, where a runner keeps rolling south toward the cave and escapes
const ESCAPE_BAND_TOP = 23;
// a runner this far south for this long without escaping is stuck short of the cave
const LINGER_TICKS = 50;
// how much called food to carry: for the trap food, the mainstack and a spare
const READY_FOOD = 4;
// a runner standing still this long short of its food is stuck behind something, e.g. a wave 10 crater
const STUCK_TICKS = 10;
// the foods in a dispenser take, and the slots to keep free for picking food back up
const STOCK_FOODS = 5;
const FREE_SLOTS = 4;
// a dying runner spends its trap charge about 5 ticks after eating, so others eating by then die on the same charge
const MULTIKILL_TICKS = 4;

/**
 * Tells apart runners that are far enough south to roll toward the cave and escape from ones that linger there, e.g. in
 * a wave 10 pocket.
 */
export class EscapeWatch {
  readonly #enteredOn = new Map<number, number>();

  constructor(private readonly d: DefenderApi) {}

  /** Records when each runner in view entered the far south. */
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
 * Returns a runner that's been stuck since the tick or longer. This leaves out runners the defender was holding off the
 * trap food until then.
 */
export function stuckSince(d: DefenderApi, since: number): RunnerView | undefined {
  return d.game.tick - since >= STUCK_TICKS ? d.game.runners.find(isStuck) : undefined;
}

/** Picks up food near the trap food that isn't the call, e.g. a lure's bad food, which would send a runner away. */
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
  return near.find(({ kind }) => kind !== call && isFood(kind));
}

/**
 * Picks up the food that a stuck runner is targeting so it moves on, then waits for it to move. With a full inventory,
 * drops spare food on the mainstack first.
 */
export function* unstick(d: DefenderApi, { tile: at }: ItemView, mainstack: Tile): ScriptSteps {
  d.note("took back food a runner was stuck on");
  const foods = () => d.game.groundAt(at).filter(({ kind }) => isFood(kind));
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
 * Returns whether to fetch supplies: every runner in view is walking to the trap food, and the defender lacks logs, or
 * food for runners out of view.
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

// whether every runner left is in view and will eat the trap food close enough together to die on the trap's last
// charge
function multikillsAll(d: DefenderApi, trapFood: Tile): boolean {
  const counted = d.game.runners.filter(({ deathCounted }) => !deathCounted);
  if (d.game.traps.east.charges === 0 || counted.length < d.game.runnersLeft) {
    return false;
  }
  // a dying runner has stood still since it ate
  const eatsIn = counted.map(({ dying, ticksStandingStill, target, position }) => {
    if (dying) {
      return -ticksStandingStill;
    }
    return target !== null && sameTile(target.tile, trapFood) ? chebyshev(position, trapFood) : Infinity;
  });
  return Math.max(...eatsIn) - Math.min(...eatsIn) <= MULTIKILL_TICKS;
}

// whether the defender is low on the called food or out of a food the next call could be, with room to take more and
// keep slots free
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
