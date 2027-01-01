import type { DefenderApi, Food, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { DISTRACTION_FOOD, NORTH_OF_TRAP } from "../../tiles";
import { TICK } from "../../core/time";
import { FOODS, RUNNER_CORE_TICKS } from "../../mechanics";
import { timersIn, type RunnerTimersView } from "../penance/runner-timers";

/** A core timer and Npc Int that runners are on. */
type Moment = Pick<RunnerView, "coreTimer" | "npcInt">;
// long enough for any moment to come up again
const MOMENT_REPEATS = 2 * RUNNER_CORE_TICKS;

// when the rest of a stack multis if its lowest id runner dies eating
const STACK_MULTI: Moment = { npcInt: 0, coreTimer: 3 };
// when to click the take, so it lands on a soft crash after the crashed runners go for the food
const TAKE_CLICK: Moment = { npcInt: 0, coreTimer: 4 };
// when to click the restock and repair, before the runners' next search
const RESTOCK_CLICK: Moment = { npcInt: 0, coreTimer: 2 };
const RESTOCK_FOOD = 3;
const RETARGET_LIMIT = 20;
// the tick after a crashed runner starts its free movement
const AFTER_FREE_MOVEMENT: Moment = { npcInt: 1, coreTimer: 1 };
// how long after the step-off click the stack's lead eats: the defender steps off, then the lead steps on and eats
const STEP_OFF_EAT_TICKS = 3;

function isAt({ coreTimer, npcInt }: Moment, moment: Moment): boolean {
  return coreTimer === moment.coreTimer && npcInt === moment.npcInt;
}

// whether the rest of a stack soft crashes if its lowest id runner dies eating now
function stackSoftCrashes({ coreTimer, npcInt }: Moment): boolean {
  return npcInt === 1 && coreTimer > 0;
}

// the runners walking to the trap food along with the lowest id one, which eats first
function trapFoodStack(d: DefenderApi): RunnerView[] {
  const going = d.game.runners
    .filter(({ dying, target }) => !dying && target !== null && sameTile(target.tile, NORTH_OF_TRAP))
    .sort((a, b) => a.id - b.id);
  const [lead] = going;
  return lead === undefined ? [] : going.filter(({ position }) => sameTile(position, lead.position));
}

/**
 * Returns whether a stack walking to the trap food will leave runners hard crashed on it, taking the tile before the
 * defender can block it. The lead eats on the tick after it reaches the food and dies on the charged trap.
 *
 * @category Trap crashes
 */
export function stackHardCrashes(d: DefenderApi): boolean {
  const [lead, ...rest] = trapFoodStack(d);
  if (lead === undefined || rest.length === 0 || d.game.traps.east.charges === 0) {
    return false;
  }
  const ticks = chebyshev(lead.position, NORTH_OF_TRAP) + 1;
  const eatsOn = timersIn(lead, ticks);
  return !isAt(eatsOn, STACK_MULTI) && !stackSoftCrashes(eatsOn);
}

// the usual tile, then ones to its east
const DISTRACTION_TILES = [DISTRACTION_FOOD, tile(43, 38), tile(44, 38)];

/**
 * Returns where to drop distraction food. That's the usual tile, or one further east if a runner is on it or walking
 * there. The defender can't block a runner that's already on the food's tile, so it would eat.
 *
 * @category Trap crashes
 */
export function distractionTile(d: DefenderApi): Tile {
  const taken = (at: Tile) =>
    d.game.runners.some(
      ({ dying, position, destination }) =>
        !dying && (sameTile(position, at) || (destination !== null && sameTile(destination, at))),
    );
  return DISTRACTION_TILES.find((at) => !taken(at)) ?? DISTRACTION_FOOD;
}

/**
 * Draws crashed runners off the trap food with a food on the given tile. Takes it back once they go for it so they soft
 * crash, then walks back onto the trap food. If every crashed runner walks off on its free movement instead, takes the
 * food back at once and returns false.
 */
export function* drawOffTheTrapFood(d: DefenderApi, at: Tile): ScriptSteps<boolean> {
  if (!sameTile(d.me.position, at)) {
    yield* d.walkTo(at);
  }
  const food = heldFood(d, yield* d.hearCall());
  yield* d.drop(1, food);
  const crashed = () => d.game.runners.filter(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP));
  // crashed runners that walk off on their free movement leave the tile open for the defender to block
  yield* d.waitUntil(() => runnersAt(d, AFTER_FREE_MOVEMENT), MOMENT_REPEATS);
  const stayed = crashed().length > 0;
  if (stayed) {
    const drawn = ({ target }: RunnerView) => target !== null && sameTile(target.tile, at);
    yield* d.waitUntil(() => crashed().every(drawn), RETARGET_LIMIT);
    yield* d.waitUntil(() => runnersAt(d, TAKE_CLICK), MOMENT_REPEATS);
  }
  yield* d.take(at, food);
  yield* d.walkTo(NORTH_OF_TRAP);
  return stayed;
}

// a held food other than the call, e.g. the last call's, to save the called food for the trap
function heldFood(d: DefenderApi, call: Food): Food {
  return FOODS.find((food) => food !== call && d.me.inventory.includes(food)) ?? call;
}

function firstLiving(d: DefenderApi): RunnerView | undefined {
  return d.game.runners.find(({ dying }) => !dying);
}

// all runners spawn on the same core timer, so the first one tells for the rest
function runnersAt(d: DefenderApi, moment: Moment): boolean {
  const runner = firstLiving(d);
  return runner !== undefined && isAt(runner, moment);
}

// how many ticks after the lead eats the rest multi, or null if its eat hard crashes them
function multiAfterEat(eatsOn: RunnerTimersView): number | null {
  if (isAt(eatsOn, STACK_MULTI)) {
    return 0;
  }
  return stackSoftCrashes(eatsOn) ? RUNNER_CORE_TICKS - eatsOn.coreTimer + STACK_MULTI.coreTimer : null;
}

/**
 * Waits for the step-off click that makes the rest of a stack soft crash when its lead eats. They then search for food
 * again, rather than hard crash on the trap food.
 *
 * @category Trap crashes
 */
export function* waitForSoftStepOff(d: DefenderApi): ScriptSteps {
  const softCrashes = () => {
    const runner = firstLiving(d);
    return runner !== undefined && stackSoftCrashes(timersIn(runner, STEP_OFF_EAT_TICKS));
  };
  yield* d.waitUntil(softCrashes, MOMENT_REPEATS);
}

/**
 * Returns the earliest step-off click that multikills once the last runner is on the stack, or null if none does by the
 * latest time. If the lead's eat soft crashes the rest, they multi when they next look for food, a slow multi.
 *
 * @category Trap and multikills
 */
export function slowMultiClick(d: DefenderApi, onTheStackBy: number, latest: number): number | null {
  const runner = firstLiving(d);
  if (runner === undefined) {
    return null;
  }
  for (let ticks = 0; d.time + (ticks + STEP_OFF_EAT_TICKS) * TICK <= latest + TICK / 2; ticks++) {
    const after = multiAfterEat(timersIn(runner, ticks + STEP_OFF_EAT_TICKS));
    const multi = after === null ? null : d.time + (ticks + STEP_OFF_EAT_TICKS + after) * TICK;
    if (multi !== null && multi >= onTheStackBy - TICK / 2 && multi <= latest + TICK / 2) {
      return Math.round((d.time + ticks * TICK) * 10) / 10;
    }
  }
  return null;
}

/**
 * Draws crashed runners off the trap food. Drops a food nearby as the stack's lead eats, and takes it back once
 * they go for it so they soft crash. Then restocks and repairs the trap before their next search. If every crashed
 * runner walks off on its free movement instead, takes the food back at once and returns false.
 *
 * @category Trap crashes
 */
export function* distractCrashedRunners(d: DefenderApi): ScriptSteps<boolean> {
  d.note("distracted runners crashed on the trap food");
  const at = distractionTile(d);
  yield* d.walkTo(at);
  // drop the food as the lead starts dying on the trap, which leaves the rest crashed there
  yield* d.waitUntil(
    () => d.game.runners.some(({ dying, position }) => dying && sameTile(position, NORTH_OF_TRAP)),
    Infinity,
  );
  if (!(yield* drawOffTheTrapFood(d, at))) {
    return false;
  }
  yield* d.waitUntil(() => runnersAt(d, RESTOCK_CLICK), MOMENT_REPEATS);
  const call = yield* d.hearCall();
  const repair = d.game.traps.east.needsRepair ? [d.clicks.repair()] : [];
  yield* d.send(...d.clicks.drop(RESTOCK_FOOD, call), ...repair);
  yield* d.waitUntil(() => d.me.idle, Infinity);
  return true;
}
