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
import { PERFECT_STOCK_CLICK, slowMultiClick } from "ba-sim/utils/defender";
import { followsMe, hideFromHealerSpawn, wentWestAndSouth, wentWestTwice } from "ba-sim/utils/penance";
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

// the 60s strat's tiles, by the east wall, where the 6s healer aggros the defender
const WALL_APPROACH = tile(46, 31);
// safety food drop spot, pulls 6s to east wall
const EAST_WALL = tile(47, 29);
const SHIR_MAINSTACK_FOOD = 5;
// 4 east of shir mainstack
const DELAY_18_HEALER = tile(SHIR_MAINSTACK.x + 4, SHIR_MAINSTACK.y);
// two tiles west of the west logs, out of sight of the 24s
const LOGS_HIDING_TILE = tile(26, 45);
// 1 ne of the n trap food
const BESIDE_NORTH_FOOD = tile(46, 36);
// keeps runners from dying and allows them to stack n of the e trap food
const RELURE_TILE = tile(45, 38);
// step south, since stepping north can block an east last runner, unless that blocks one coming from the south
const MULTI_STEP_OFF = tile(EAST_OF_TRAP.x, EAST_OF_TRAP.y - 2);
const NORTH_MULTI_STEP_OFF = tile(EAST_OF_TRAP.x, EAST_OF_TRAP.y + 2);
// stepping off the north food then soft crashes
const STEP_OFF_CYCLE_TICK = 4;
// where the player healer body blocks the 42 and 48
const HEALER_BLOCK = tile(46, 39);
const BLOCKED_SPOT = tile(47, 39);
const FORTY_TWO_SECOND_ID = 5;
// last possible step out that leaves time to drop, repair and mk at 54.0
const LAST_STEP_OUT = 48.0;
// a later step off the north food can't finish the relure before the 42 spawns
const RELURE_CLICK = 37.8;
// puts the defender 1e of the trap as the 42 spawns
const LATE_STEP_TO_TRAP = 41.4;
// brings the 42 to its body block spot
const LATE_STEP_EAST = 45.0;
// the last repair that finishes before the 54.0 multikill
const LAST_LATE_REPAIR = 51.0;
const LAST_RUNNER_ID = 6;
// 42.0
const LATE_RUNNER_SPAWN_TICK = 70;
const MULTIKILL = 54.0;
// a later multikill that kills every runner beats a shot at a stray
const LATEST_HELD_MULTIKILL = 63.0;
// runners stand on the stack before the lead steps onto the food, or they crash on it
const STACK_MARGIN = 2 * TICK;
// the 54.0 multikill's runners die on 55.8, the first click whose shot passes them over for the stray
const STACK_DIES_CLICK = 55.8;

/**
 * Def strat for 60s w6. Healer can 1x or 2x OS for 42 and 48 reserve spawns.
 *
 * This is an east start strat, so it requires some fixes for early runner crashes and may result in some
 * late (but uncommon) runner deaths. Because there is typically no coll lure, the def helps lure the 6s healer
 * to the east wall while delaying the 12s, dipping east of the ms for the 18s, and hiding from the 24s.
 *
 * A simple relure maneuever helps keep the 42 and 48 reserves on optimal body block spots while waiting along the east
 * wall. The defender usually multikills at 54.0 to end the wave on time. Some crashes and bad perms need a later one,
 * up to 60 with a last west runner spawning at 42.
 */
export default defenderScript({
  id: "w6-60s-def",
  name: "60s def",
  role: "defender",
  waves: [6],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* d.waitUntilTime(PERFECT_STOCK_CLICK);
    yield* d.stock();
    yield* d.walkTo(WALL_APPROACH);
    yield* d.startWalking(EAST_WALL);
    yield* d.waitUntilOn(EAST_WALL);
    const firstCall = yield* d.hearCall();
    // safety food to bring back runners that crash s
    yield* d.drop(1, d.badFood);
    yield* hideFromHealerSpawn(d, 12.0);
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropOnArrival(4);
    yield* dropTrailAndMs(d);
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(LOGS_HIDING_TILE);
    // helps healer put 4 food on it before running back to restock
    yield* hideFromHealerSpawn(d, 24.0);
    yield* d.take(WEST_LOGS, "logs");
    yield* waitAndRepairNorth(d, firstCall);
    yield* executeSecondCall(d);
  },
});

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
    // in the zone the runner walks into, so it searches and finds the mainstack
    yield* d.startWalking(WEST_OF_HAMMER);
    yield* d.dropOnArrival(1);
    d.note("recovered a ww first runner");
  } else {
    // where the 18s healer loses track of the defender
    yield* d.walkTo(DELAY_18_HEALER);
  }
}

function targetsNorthFood(runner: RunnerView): boolean {
  return runner.target !== null && sameTile(runner.target.tile, NORTH_OF_TRAP);
}

/**
 * Waits for a runner to die before stepping 1n of trap. Potentially drops 2nd call food, repairs ASAP
 */
function* waitAndRepairNorth(d: DefenderApi, firstCall: Food): ScriptSteps {
  const lastKill = () => d.game.traps.east.charges === 0 || d.game.runners.some((runner) => runner.dying);
  yield* d.walkTo(BESIDE_NORTH_FOOD);
  yield* d.waitUntil(() => lastKill() || d.game.runners.some((runner) => sameTile(runner.position, NORTH_OF_TRAP)));
  yield* d.walkTo(NORTH_OF_TRAP);
  // the heard call blanks when the call changes
  if (d.heard !== firstCall) {
    yield* d.drop(1);
  }
  yield* d.waitUntil(lastKill);
  yield* d.repair();
  d.note("repaired on the north food");
}

// wait for the player healer to get into position next to the 42 and land a food on it. Only then can you step out.
// a human healer clicks the 42 after arriving, so their arrival is too early
// if no 42, then it doesn't matter, just step out.
function fortyTwoIsBlocked(d: DefenderApi): boolean {
  const healer = d.game.healer(FORTY_TWO_SECOND_ID);
  if (healer === undefined) {
    return true;
  }
  const onBlock = d.game.players("healer").some(({ position }) => sameTile(position, HEALER_BLOCK));
  const chasing = followsMe(d, healer);
  return onBlock && healer.foodsEaten > 0 && (!chasing || sameTile(healer.position, BLOCKED_SPOT));
}

// if an early runner crashed beforehand and will eat later than other runners, it won't insta-retarget on the multi.
// instead it'll just crash
function earlierRunnerIsLate(living: readonly RunnerView[]): boolean {
  return living.some(
    (runner) => !onTheStack(runner) && living.some((other) => onTheStack(other) && other.id > runner.id),
  );
}

// A hard crashed runner searches again on its next cycle and targets the food item another runner is about to eat, so
// it crashes again. The hold lets it retarget first.
function crashedRunnerSharesFood(living: readonly RunnerView[]): boolean {
  const crashed = living.filter((runner) => runner.target === null && !onTheStack(runner));
  // an earlier runner on the stack eats on the step-off, before the crashed runner searches
  const eatsLater = (runner: RunnerView, other: RunnerView) =>
    targetsTrapFood(other) && (other.id > runner.id || !onTheStack(other));
  return (
    crashed.length > 1 || crashed.some((runner) => living.some((other) => other !== runner && eatsLater(runner, other)))
  );
}

function targetsTrapFood(runner: RunnerView): boolean {
  return runner.target !== null && chebyshev(runner.target.tile, EAST_TRAP) <= 1;
}

// this dude can't reach the trap in time for a 54.0 or 57.0 mk
function lastRunnerIsLateAndWest(d: DefenderApi): boolean {
  const last = d.game.runner(LAST_RUNNER_ID);
  return last !== undefined && last.spawnedOn >= LATE_RUNNER_SPAWN_TICK && last.freeMovements[0] === "west";
}

// waits on the east wall until the healer has the 42 body blocked, then steps back to drop and repair
function* relure(d: DefenderApi): ScriptSteps {
  // normally click to step-off at 37.8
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

// too late to drop at the relure tile, which would lose the 42, so this lures it from next to the trap
function* lateRelure(d: DefenderApi): ScriptSteps {
  d.note("late relure from next to the trap");
  yield* d.waitUntilTime(LATE_STEP_TO_TRAP);
  yield* d.startWalking(EAST_OF_TRAP);
  yield* d.dropOnArrival(4);
  yield* d.waitUntilTime(LATE_STEP_EAST);
  yield* d.startWalking(TWO_EAST_OF_TRAP);
  yield* d.waitUntil(() => fortyTwoIsBlocked(d) || d.time >= LAST_STEP_OUT);
  yield* d.walkTo(EAST_OF_TRAP);
  // runners that reached the food during the step east die on the trap, so a repair before that does nothing
  yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.time >= LAST_LATE_REPAIR);
  yield* d.repair();
  d.note("repaired next to the trap");
}

/**
 * Waits for a soft crash tick to do the relure sequence, which moves into the cubby to bring the 42 into position, and
 * then repairs and multikills at the first opportunity.
 */
function* executeSecondCall(d: DefenderApi): ScriptSteps {
  const softCrashes = () =>
    d.game.runners.every((runner) => !targetsNorthFood(runner) || runner.cycleTick === STEP_OFF_CYCLE_TICK);
  // an earlier step off leaves the runners' cycle tick 4 at 37.8 with the food gone, which crashes them
  yield* d.waitUntilTime(RELURE_CLICK);
  yield* d.waitUntil(() => softCrashes() || d.time > RELURE_CLICK + TICK / 2);
  yield* d.time > RELURE_CLICK + TICK / 2 ? lateRelure(d) : relure(d);
  // a late west last runner is known well before the multikill, so the call goes out once the cannon is ready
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

// a runner still alive once the trap is spent can be shot from the cannon instead. The defender waits for the last
// runner to die, since the wave counts as lost once the defender is done with the trap empty
function* callForEmptyTrap(d: DefenderApi): ScriptSteps {
  const living = () => d.game.runners.filter(({ dying }) => !dying);
  const spent = () => d.game.traps.east.charges === 0 && living().length > 0;
  yield* d.waitUntil(() => living().length === 0 || spent());
  if (spent() && !runnerShotCalled(d)) {
    callShootRunner(d, d.time + TICK, "called shoot runner for the empty trap");
  }
  yield* d.waitUntil(() => living().length === 0);
}

/**
 * Holds the multikill when runners would share food, for a slow multi once the last of them reaches the stack, by 63.0.
 * A lone stray that won't reach it by then gets a shot from the cannon instead.
 */
function* holdOrShootStray(d: DefenderApi): ScriptSteps {
  const living = d.game.runners.filter(({ dying }) => !dying);
  const arrivals = new Map(living.map((runner) => [runner, stackArrival(d, runner, EAST_TRAP) ?? Infinity]));
  const strays = living.filter((runner) => arrivals.get(runner)! > LATEST_HELD_MULTIKILL);
  const [stray] = strays;
  if (strays.length === 1 && canShootRunner(d, stray!, EAST_LAUNCHER)) {
    // a stray nearer the launcher than the stack is already the target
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

// public chat, since a shooter with the launcher open still sees the overhead text. The time is the shooters' first
// click, which reads a tick after the call
function callShootRunner(d: DefenderApi, at: number, note: string): void {
  d.note(note);
  d.chat(`shoot runner at ${at.toFixed(1)}`, "public");
}

function multiStepOff(d: DefenderApi): Tile {
  const fromTheSouth = d.game.runners.some(
    (runner) => !runner.dying && !onTheStack(runner) && runner.position.y < EAST_OF_TRAP.y,
  );
  return fromTheSouth ? NORTH_MULTI_STEP_OFF : MULTI_STEP_OFF;
}

function onTheStack(runner: RunnerView): boolean {
  return Math.abs(runner.position.x - EAST_OF_TRAP.x) + Math.abs(runner.position.y - EAST_OF_TRAP.y) <= 1;
}
