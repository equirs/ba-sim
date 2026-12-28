import { defenderScript, tile, type Command, type DefenderApi, type RunnerView, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, eachTick } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { redStep, toEastLauncher, type RedPlan } from "ba-sim/utils/cannon";
import { eastStart, grabLogs, killLeftoverRunners, repairIfBroken } from "ba-sim/utils/defender";
import { seenMoves, wentWestAndSouth, wentWestTwice } from "ba-sim/utils/penance";
import {
  healerOnMe,
  nearsEastCannonWall,
  westStart,
  holdsForRezonedRp,
  redTargets,
  type RedTargets,
} from "ba-sim/presets";
import {
  EAST_CANNON,
  EAST_LAUNCHER,
  EAST_LOGS,
  HENKE_MAINSTACK,
  NORTH_OF_CANNON,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
  TWO_EAST_OF_TRAP,
  WEST_OF_HAMMER,
  WEST_OF_TRAP,
} from "ba-sim/tiles";
import { TRAP_CHARGES, isFood } from "ba-sim/mechanics";
// must repair before runners eat again, otherwise the charge is wasted
const WEST_REPAIR = 31.2;

/**
 * Wave 5 54s, east start, good for teaching. Mid start cape strat is strictly better but harder to execute.
 * Dip east to lose the 18s healer, then stand on trap food. Fake multi at 36.0 or multi later, then go to cannon, lure
 * the 36s there and shoot reds.
 * "West start" plays the first call from the west instead, same for every perm.
 */
export default defenderScript({
  id: "w5-54s-def",
  name: "54s def",
  role: "defender",
  waves: [5],
  formats: ["DuoAtt"],
  params: { westStart: { kind: "toggle", label: "West start", default: false } },
  *run(d, { westStart: west }) {
    d.keepCalling();
    const choice = { fakeMulti: false };
    const start = west
      ? { west, firstCall: westStart(d), repairAt: WEST_REPAIR }
      : { west, firstCall: eastFirstCall(d), repairAt: 0 };
    yield* eachTick(() => callFiftyOne(d, choice), defend(d, choice, start));
  },
});

const MAINSTACK_FOOD = 4;

function* eastFirstCall(d: DefenderApi): ScriptSteps {
  yield* eastStart(d);
  yield* d.waitUntilTime(13.8);
  yield* d.dropAndWalk(MAINSTACK_FOOD, SHIR_MAINSTACK, yield* d.hearCall());
  yield* d.waitUntilTime(15.6);
  yield* d.drop(1, d.badFood);
  yield* d.waitUntilTime(16.2);
  if (wentWestAndSouth(d, 1)) {
    yield* d.startWalking(HENKE_MAINSTACK);
  }
  yield* d.waitUntilTime(16.8);
  if (wentWestTwice(d, 1)) {
    yield* relureWestRunner(d);
  } else {
    yield* d.drop(MAINSTACK_FOOD, yield* d.hearCall());
    yield* d.waitUntilTime(17.4);
    yield* d.startWalking(tile(39, 43));
    yield* d.waitUntilTime(19.2);
  }
  yield* grabLogs(d, EAST_LOGS);
  yield* d.startWalking(NORTH_OF_CANNON);
  yield* d.waitUntilTime(26.4);
  yield* letFirstRunnerEat(d);
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* blockWestRunner(d);
  yield* d.waitUntilTime(28.8);
  yield* repairIfBroken(d);
  yield* d.drop(1, yield* d.hearCall());
}

function* relureWestRunner(d: DefenderApi): ScriptSteps {
  yield* d.dropAndWalk(MAINSTACK_FOOD - 1, WEST_OF_HAMMER, yield* d.hearCall());
  yield* d.dropOnArrival(1);
  d.note("recovered a ww first runner");
}

// longest a run to logs takes
const LOGS_TICKS = 30;
// relure a w w runner off the trap food here so it eats and frees up the last spawn
const BESIDE_NORTH_FOOD = tile(46, 36);
// last spawn check that still gives the last runner time to stack
const LAST_SPAWN = 36.0;

// only 4 runners fit at once, so standing on trap food before any die delays the last one
function* letFirstRunnerEat(d: DefenderApi): ScriptSteps {
  if (d.game.runnersLeft < d.game.runnersTotal) {
    return;
  }
  yield* d.startWalking(BESIDE_NORTH_FOOD);
  yield* d.waitUntil(() => d.game.runnersLeft < d.game.runnersTotal || d.time >= LAST_SPAWN, LOGS_TICKS);
}

const SECOND_RUNNER = 2;

// If the 2nd runner is about to crash west, stop next to it to block it. It then ends on (39,36) and sees trap food.
// From (38,36) it would go back to ms and crash again.
function* blockWestRunner(d: DefenderApi): ScriptSteps {
  const runner = d.game.runner(SECOND_RUNNER);
  const { position } = d.me;
  const headingAtDefender =
    runner !== undefined &&
    runner.target === null &&
    sameTile(runner.position, tile(position.x + 2, position.y)) &&
    runner.destination !== null &&
    runner.destination.x < runner.position.x;
  if (headingAtDefender) {
    yield* d.startWalking(position);
    yield* d.walkTo(NORTH_OF_TRAP);
    d.note("blocked the second runner's west crash");
  }
}

interface MultiChoice {
  fakeMulti: boolean;
}

interface Start {
  readonly west: boolean;
  readonly firstCall: ScriptSteps;
  readonly repairAt: number;
}

const FIRST_SPAWN_CHECK = 30.0;
const FAKE_MULTI = 36.0;
// must step off at this time or 6.0 later for the stack to eat together, 3 seconds after
const MULTI = 42.0;

function* defend(d: DefenderApi, choice: MultiChoice, { west, firstCall, repairAt }: Start): ScriptSteps {
  yield* firstCall;
  yield* standOnTrapFood(d, FIRST_SPAWN_CHECK);
  // last runner only spawns at 30.0 if one died before then
  const lastSpawned = d.game.runner(d.game.runnersTotal) !== undefined;
  if (lastSpawned) {
    yield* standOnTrapFood(d, repairAt);
    yield* repairIfDamaged(d);
  }
  yield* standOnTrapFood(d, FAKE_MULTI);
  if (lastSpawned && canFakeMulti(d, west)) {
    choice.fakeMulti = true;
    yield* fakeMultiToLauncher(d);
    return;
  }
  yield* standOnTrapFood(d, MULTI);
  if (!everyRunnerStacked(d)) {
    yield* holdForLateRunner(d);
  }
  yield* stepOffForTheMultikill(d);
  yield* killLeftoverRunners(d);
}

// stand on trap food, repair if the trap broke
function* standOnTrapFood(d: DefenderApi, until: number): ScriptSteps {
  while (d.time < until) {
    if (d.game.traps.east.charges === 0) {
      yield* repairIfBroken(d);
    } else {
      yield* d.wait();
    }
  }
}

function* repairIfDamaged(d: DefenderApi): ScriptSteps {
  if (d.game.traps.east.charges < TRAP_CHARGES && d.me.count("logs") > 0) {
    yield* d.repair();
  }
}

const FOURTH_RUNNER = 4;

// Can't fake multi if: 4th runner is e (eats the north food right away and crashes the rest), an earlier runner isn't
// stacked, the repair ran past 36.0, or it's a west start and the last runner is w.
function canFakeMulti(d: DefenderApi, west: boolean): boolean {
  const [fourthMovement] = seenMoves(d, FOURTH_RUNNER);
  const earlier = d.game.runners.filter(({ id }) => id < FOURTH_RUNNER);
  return (
    d.time === FAKE_MULTI &&
    d.game.traps.east.charges === TRAP_CHARGES &&
    fourthMovement !== "east" &&
    !(west && seenMoves(d, d.game.runnersTotal)[0] === "west") &&
    earlier.every((runner) => isStacked(runner) || isHeadingToTrap(runner))
  );
}

function isStacked({ position }: RunnerView): boolean {
  return Math.abs(position.x - NORTH_OF_TRAP.x) + Math.abs(position.y - NORTH_OF_TRAP.y) === 1;
}

function isHeadingToTrap({ target }: RunnerView): boolean {
  return target !== null && sameTile(target.tile, NORTH_OF_TRAP);
}

// drop here as the stack is about to eat to pull it off trap food, the food west of trap brings it back
const NORTH_OF_STACK = tile(NORTH_OF_TRAP.x, NORTH_OF_TRAP.y + 3);
const FAKE_MULTI_DROP = 37.2;
// 4 instead of 3 in case runners need to die sooner for a 51
const FAKE_MULTI_FOOD = 4;

function* fakeMultiToLauncher(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_STACK);
  yield* d.waitUntilTime(FAKE_MULTI_DROP);
  yield* d.drop(1, yield* d.hearCall());
  yield* d.startWalking(WEST_OF_TRAP);
  yield* d.dropOnArrival(FAKE_MULTI_FOOD);
  yield* d.startWalking(EAST_CANNON);
  d.note("fake multi, then the egg launcher");
  yield* toEastLauncher(d, redPlan(d));
  yield* atTheLauncher(d);
  yield* killLeftoverRunners(d);
}

const THIRTY_SIX_SECOND = 5;

// also hold reds if a teammate is rezoning an rp
function redPlan(d: DefenderApi, seen?: RedTargets): RedPlan {
  const plan = {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(d) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(d, THIRTY_SIX_SECOND),
  };
  return seen === undefined ? plan : { ...plan, hold: () => holdsForRezonedRp(d, plan, seen) };
}

// Save 2 reds for the 36s, or 1 after a 51p, to shoot during the main's cape. Shoot any spares at the 18s or 24s.
function heardFiftyOne(p: DefenderApi): boolean {
  return heardChat(p, "51p");
}

// Shoot reds while the runners die on the stack. If a crash empties the trap, go back to it. Shoot reds before cleaning
// up any other leftovers.
function* atTheLauncher(d: DefenderApi): ScriptSteps {
  const seen = redTargets();
  while (d.game.eggsLoaded("red") > 0 && healersLeft(d)) {
    if (d.game.runnersLeft > 0 && d.game.traps.east.charges === 0) {
      yield* killLeftoverRunners(d);
    } else {
      yield* redStep(d, EAST_LAUNCHER, redPlan(d, seen));
    }
  }
}

function healersLeft(d: DefenderApi): boolean {
  return d.game.healers.some(({ dying }) => !dying);
}

function everyRunnerStacked(d: DefenderApi): boolean {
  return stackedRunners(d) === d.game.runnersLeft;
}

function stackedRunners(d: DefenderApi): number {
  return d.game.runners.filter(isStacked).length;
}

const LATE_MULTI = 48.0;
const LAST_MULTI = 54.0;
// a runner this far away at 48.0 won't make a 54.0 end, so hold the stack for it
const FAR_FROM_FOOD = 8;

// a later multi beats leaving a runner alone for minutes, e.g. one that spawned at 36.0
function* holdForLateRunner(d: DefenderApi): ScriptSteps {
  yield* standOnTrapFood(d, LATE_MULTI);
  const farRunner = d.game.runners.some(({ position }) => {
    return chebyshev(position, NORTH_OF_TRAP) > FAR_FROM_FOOD;
  });
  if (farRunner) {
    yield* standOnTrapFood(d, LAST_MULTI);
    d.note("multikilled at 54.0 for a runner that came late");
  } else {
    d.note("multikilled at 48.0 for a runner that crashed");
  }
}

function* stepOffForTheMultikill(d: DefenderApi): ScriptSteps {
  const restock = yield* missingTrapFood(d);
  if (everyRunnerStacked(d) && d.time < LAST_MULTI) {
    // going to the launcher also steps you off the food and lures the 36s there
    yield* d.send(...restock, d.clicks.walk(EAST_CANNON));
    d.note("went to the egg launcher");
    yield* toEastLauncher(d, redPlan(d));
    yield* atTheLauncher(d);
  } else {
    yield* d.send(...restock, d.clicks.walk(TWO_EAST_OF_TRAP));
  }
}

// Drops to make up any missing trap food (1 per runner left) as you step off. Food on the ground is all good, since you
// only drop first call food there.
function* missingTrapFood(d: DefenderApi): ScriptSteps<Command[]> {
  const onTheTrap = d.game.groundAt(NORTH_OF_TRAP).filter(({ kind }) => isFood(kind)).length;
  const missing = d.game.runnersLeft - onTheTrap;
  return missing > 0 ? d.clicks.drop(missing, yield* d.hearCall()) : [];
}

// 1 for the 18s or 24s, 1 stays loaded to shoot during the main's cape
const FIFTY_ONE_REDS = 2;

// Call 51p if the 36s is on you with enough reds loaded, only after a fake multi. If you multi at 42.0, the 36s gets to
// the cannon too late, so it's a 54.
function callFiftyOne(d: DefenderApi, { fakeMulti }: MultiChoice): void {
  if (
    !heardFiftyOne(d) &&
    fakeMulti &&
    healerOnMe(d, THIRTY_SIX_SECOND) &&
    d.game.eggsLoaded("red") >= FIFTY_ONE_REDS
  ) {
    d.chat("51p");
  }
}
