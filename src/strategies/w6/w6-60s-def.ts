import {
  defenderScript,
  tile,
  type DefenderApi,
  type Food,
  type RunnerView,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import { canShootRunner, runnerTarget } from "ba-sim/utils/cannon";
import { slowMultiClick, stockAtStart } from "ba-sim/utils/defender";
import { followsMe, checkHiddenAtSpawn, wentWestAndSouth, wentWestTwice } from "ba-sim/utils/penance";
import { cannonReady, runnerShotCalled, stackArrival } from "ba-sim/presets";
import {
  TWO_EAST_OF_TRAP,
  EAST_TRAP,
  WEST_OF_HAMMER,
  HENKE_MAINSTACK,
  WEST_LOGS,
  EAST_LOGS,
  EAST_OF_TRAP,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
  SOUTH_EAST_OF_TRAP,
  TRAIL,
  EAST_LAUNCHER,
} from "ba-sim/tiles";

// east wall, where the 6s aggros on you
const WALL_APPROACH = tile(46, 31);
// safety food drop spot, pulls 6s to east wall
const EAST_WALL = tile(47, 29);
// 2w of west logs, out of the 24s's sight
const LOGS_HIDING_TILE = tile(26, 45);

/**
 * Def strat for 60s w6. Healer can 1x or 2x OS for 42 and 48 reserve spawns.
 * East start, so it needs some fixes for early runner crashes and may result in some late (but uncommon) runner deaths.
 * No coll lure, so help lure the 6s to the east wall while delaying the 12s, dip east of the ms for the 18s, hide from
 * the 24s.
 * A simple relure keeps the 42 and 48 on their block spots along the east wall. Usually multi at 54.0. Some
 * crashes and bad perms need a later one, up to 60 if a w last runner spawns at 42.
 */
export default defenderScript({
  id: "w6-60s-def",
  name: "60s def",
  role: "defender",
  waves: [6],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* stockAtStart(d);
    yield* d.walkTo(WALL_APPROACH);
    yield* d.startWalking(EAST_WALL);
    yield* d.waitUntilOn(EAST_WALL);
    const firstCall = yield* d.hearCall();
    // safety food to bring back runners that crash s
    yield* d.drop(1, d.badFood);
    yield* checkHiddenAtSpawn(d, 12.0);
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropOnArrival(4);
    yield* dropTrailAndMs(d);
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(LOGS_HIDING_TILE);
    // helps healer put 4 food on it before running back to restock
    yield* checkHiddenAtSpawn(d, 24.0);
    yield* d.take(WEST_LOGS, "logs");
    yield* waitAndRepairNorth(d, firstCall);
    yield* executeSecondCall(d);
  },
});

const SHIR_MAINSTACK_FOOD = 5;
// 4 east of shir mainstack
const DELAY_18_HEALER = tile(SHIR_MAINSTACK.x + 4, SHIR_MAINSTACK.y);

// drops trail and Shir ms, recovers a first ww runner
function* dropTrailAndMs(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(SHIR_MAINSTACK);
  yield* d.waitUntilOn(TRAIL);
  yield* d.drop(1, d.badFood);
  const recover = wentWestTwice(d, 1);
  if (wentWestAndSouth(d, 1)) {
    yield* d.startWalking(HENKE_MAINSTACK);
  }
  yield* d.dropOnArrival(recover ? SHIR_MAINSTACK_FOOD - 1 : SHIR_MAINSTACK_FOOD);
  if (recover) {
    // in the zone the runner walks into, so it finds the ms
    yield* d.startWalking(WEST_OF_HAMMER);
    yield* d.dropOnArrival(1);
    d.note("recovered a ww first runner");
  } else {
    // 18s healer loses you here
    yield* d.walkTo(DELAY_18_HEALER);
  }
}

// 1 ne of the n trap food
const BESIDE_NORTH_FOOD = tile(46, 36);

/**
 * Waits for a runner to die before stepping 1n of trap. Potentially drops 2nd call food, repairs ASAP
 */
function* waitAndRepairNorth(d: DefenderApi, firstCall: Food): ScriptSteps {
  const lastKill = () => d.game.traps.east.charges === 0 || d.game.runners.some((runner) => runner.dying);
  yield* d.walkTo(BESIDE_NORTH_FOOD);
  yield* d.waitUntil(() => lastKill() || d.game.runners.some((runner) => sameTile(runner.position, NORTH_OF_TRAP)));
  yield* d.walkTo(NORTH_OF_TRAP);
  // no call right after it changes
  if (d.heard !== firstCall) {
    yield* d.drop(1);
  }
  yield* d.waitUntil(lastKill);
  yield* d.repair();
  d.note("repaired on the north food");
}

// stepping off the north food on this core timer, with npc int 0, soft crashes
const STEP_OFF_CORE_TIMER = 3;
// any later and you can't finish the relure before the 42 spawns
const RELURE_CLICK = 37.8;
const MULTIKILL = 54.0;
// runners from the 54.0 multi die on 55.8, first click that hits the stray instead of them
const STACK_DIES_CLICK = 55.8;

/**
 * Wait for a soft crash tick to start the relure, step into the cubby to bring the 42 into position, then repair and
 * multi as soon as possible.
 */
function* executeSecondCall(d: DefenderApi): ScriptSteps {
  const softCrashes = () =>
    d.game.runners.every(
      (runner) => !targetsNorthFood(runner) || (runner.npcInt === 0 && runner.coreTimer === STEP_OFF_CORE_TIMER),
    );
  // stepping off earlier hard crashes the runners, food would be gone by core timer 3 at 37.8
  yield* d.waitUntilTime(RELURE_CLICK);
  yield* d.waitUntil(() => softCrashes() || d.time > RELURE_CLICK + TICK / 2);
  yield* d.time > RELURE_CLICK + TICK / 2 ? lateRelure(d) : relure(d);
  // you know about a late w last runner well before the multi, so call it once the cannon is ready
  const callsEarly = () => lastRunnerIsLateAndWest(d) && cannonReady(d, EAST_LAUNCHER);
  yield* d.waitUntil(() => callsEarly() || d.time >= MULTIKILL - TICK / 2);
  if (d.time < MULTIKILL - TICK / 2) {
    callShootRunner(d, STACK_DIES_CLICK, "called shoot runner early");
    yield* d.waitUntilTime(MULTIKILL);
  } else {
    yield* holdOrShootStray(d);
  }
  yield* d.startWalking(multiStepOff(d));
  yield* callForEmptyTrap(d);
}

function targetsNorthFood(runner: RunnerView): boolean {
  return runner.target !== null && sameTile(runner.target.tile, NORTH_OF_TRAP);
}

// keeps runners alive, lets them stack n of the e trap food
const RELURE_TILE = tile(45, 38);
// last step out that leaves time to drop, repair and mk at 54.0
const LAST_STEP_OUT = 48.0;

// wait on the east wall until healer has the 42 blocked, then step back to drop and repair
function* relure(d: DefenderApi): ScriptSteps {
  // usually step off at 37.8
  yield* d.startWalking(SOUTH_EAST_OF_TRAP);
  yield* d.dropOnArrival(1, RELURE_TILE);
  yield* d.dropOnArrival(1, TWO_EAST_OF_TRAP);
  yield* d.waitUntilTime(45.0);
  yield* d.waitUntil(() => fortyTwoIsBlocked(d) || d.time >= LAST_STEP_OUT);
  yield* d.startWalking(EAST_OF_TRAP);
  yield* d.dropOnArrival(4);
  yield* d.repair();
  d.note("repaired next to the trap");
}

// healer blocks the 42 and 48 here
const HEALER_BLOCK = tile(46, 39);
const BLOCKED_SPOT = tile(47, 39);
const FORTY_TWO_SECOND_ID = 5;

// Wait for the healer to be next to the 42 with a food landed on it before stepping out. If there's no 42, just step
// out.
function fortyTwoIsBlocked(d: DefenderApi): boolean {
  const healer = d.game.healer(FORTY_TWO_SECOND_ID);
  if (healer === undefined) {
    return true;
  }
  const onBlock = d.game.players("healer").some(({ position }) => sameTile(position, HEALER_BLOCK));
  const chasing = followsMe(d, healer);
  return onBlock && healer.foodsEaten > 0 && (!chasing || sameTile(healer.position, BLOCKED_SPOT));
}

// puts you 1e of trap as the 42 spawns
const LATE_STEP_TO_TRAP = 41.4;
// brings the 42 to its block spot
const LATE_STEP_EAST = 45.0;
// last repair that finishes before the 54.0 multi
const LAST_LATE_REPAIR = 51.0;

// too late to drop at the relure tile without losing the 42, so lure it from next to the trap instead
function* lateRelure(d: DefenderApi): ScriptSteps {
  d.note("late relure from next to the trap");
  yield* d.waitUntilTime(LATE_STEP_TO_TRAP);
  yield* d.startWalking(EAST_OF_TRAP);
  yield* d.dropOnArrival(4);
  yield* d.waitUntilTime(LATE_STEP_EAST);
  yield* d.startWalking(TWO_EAST_OF_TRAP);
  yield* d.waitUntil(() => fortyTwoIsBlocked(d) || d.time >= LAST_STEP_OUT);
  yield* d.walkTo(EAST_OF_TRAP);
  // runners that got to the food while you stepped east die on the trap, so wait for that before repairing
  yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.time >= LAST_LATE_REPAIR);
  yield* d.repair();
  d.note("repaired next to the trap");
}

// 42.0
const LATE_RUNNER_SPAWN_TICK = 70;

// this dude can't reach the trap in time for a 54.0 or 57.0 mk
function lastRunnerIsLateAndWest(d: DefenderApi): boolean {
  const last = d.game.runner(d.game.runnersTotal);
  return last !== undefined && last.spawnedOn >= LATE_RUNNER_SPAWN_TICK && last.freeMovements[0] === "west";
}

// Public chat, shooters with the launcher open can still see it overhead. The time is their first click, a tick after
// the call.
function callShootRunner(d: DefenderApi, at: number, note: string): void {
  d.note(note);
  d.chat(`shoot runner at ${at.toFixed(1)}`, "public");
}

// a later multi that gets everyone is better than shooting a stray
const LATEST_HELD_MULTIKILL = 63.0;
// runners must be on the stack before the lead steps onto the food, otherwise they crash on it
const STACK_MARGIN = 2 * TICK;

/**
 * Hold the multi if runners would share food, then slow multi once the last one stacks, up to 63.0. If a lone stray
 * can't make it by then, call for a shot instead.
 */
function* holdOrShootStray(d: DefenderApi): ScriptSteps {
  const living = d.game.runners.filter(({ dying }) => !dying);
  const arrivals = new Map(living.map((runner) => [runner, stackArrival(d, runner, EAST_TRAP) ?? Infinity]));
  const strays = living.filter((runner) => arrivals.get(runner)! > LATEST_HELD_MULTIKILL);
  const [stray] = strays;
  if (strays.length === 1 && canShootRunner(d, stray!, EAST_LAUNCHER)) {
    // already the target if it's closer to the launcher than the stack
    const now = runnerTarget(d, EAST_LAUNCHER)?.id === stray!.id;
    callShootRunner(d, now ? d.time + TICK : STACK_DIES_CLICK, "called shoot runner");
  } else if (lastRunnerIsLateAndWest(d)) {
    d.note("held the multikill until 60.0");
    yield* d.waitUntilTime(60.0);
    return;
  }
  const stack = living.filter((runner) => !strays.includes(runner));
  if (!earlierRunnerIsLate(stack) && !crashedRunnerSharesFood(stack)) {
    return;
  }
  const lastArrival = Math.max(...stack.map((runner) => arrivals.get(runner)!));
  const at = slowMultiClick(d, lastArrival + STACK_MARGIN, LATEST_HELD_MULTIKILL);
  if (at !== null && at > d.time + TICK / 2) {
    d.note(`held the multikill until ${at.toFixed(1)}`);
    yield* d.waitUntilTime(at);
  }
}

// if an early runner crashed and will eat later than the others, it won't insta-retarget on the multi, it'll just crash
function earlierRunnerIsLate(living: readonly RunnerView[]): boolean {
  return living.some(
    (runner) => !onTheStack(runner) && living.some((other) => onTheStack(other) && other.id > runner.id),
  );
}

function onTheStack(runner: RunnerView): boolean {
  return Math.abs(runner.position.x - EAST_OF_TRAP.x) + Math.abs(runner.position.y - EAST_OF_TRAP.y) <= 1;
}

// a hard crashed runner targets the food another runner is about to eat on its next search, then crashes again. holding
// lets it retarget first
function crashedRunnerSharesFood(living: readonly RunnerView[]): boolean {
  const crashed = living.filter((runner) => runner.target === null && !onTheStack(runner));
  // earlier runners on the stack eat on the step off, before the crashed one searches
  const eatsLater = (runner: RunnerView, other: RunnerView) =>
    targetsTrapFood(other) && (other.id > runner.id || !onTheStack(other));
  return (
    crashed.length > 1 || crashed.some((runner) => living.some((other) => other !== runner && eatsLater(runner, other)))
  );
}

function targetsTrapFood(runner: RunnerView): boolean {
  return runner.target !== null && chebyshev(runner.target.tile, EAST_TRAP) <= 1;
}

// step south, since stepping north can block an e last runner (unless one is coming from the south)
const MULTI_STEP_OFF = tile(EAST_OF_TRAP.x, EAST_OF_TRAP.y - 2);
const NORTH_MULTI_STEP_OFF = tile(EAST_OF_TRAP.x, EAST_OF_TRAP.y + 2);

function multiStepOff(d: DefenderApi): Tile {
  const fromTheSouth = d.game.runners.some(
    (runner) => !runner.dying && !onTheStack(runner) && runner.position.y < EAST_OF_TRAP.y,
  );
  return fromTheSouth ? NORTH_MULTI_STEP_OFF : MULTI_STEP_OFF;
}

// If a runner is still alive once the trap is empty, it can be shot. Wait for the last runner to die, the wave counts
// as lost if you're done with an empty trap.
function* callForEmptyTrap(d: DefenderApi): ScriptSteps {
  const living = () => d.game.runners.filter(({ dying }) => !dying);
  const spent = () => d.game.traps.east.charges === 0 && living().length > 0;
  yield* d.waitUntil(() => living().length === 0 || spent());
  if (spent() && !runnerShotCalled(d)) {
    callShootRunner(d, d.time + TICK, "called shoot runner for the empty trap");
  }
  yield* d.waitUntil(() => living().length === 0);
}
