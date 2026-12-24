import {
  defenderScript,
  tile,
  type Command,
  type DefenderApi,
  type ItemKind,
  type RunnerView,
  type ScriptSteps,
} from "ba-sim";
import { chebyshev, sameTile, eachTick } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { redStep, toEastLauncher, type RedPlan } from "ba-sim/utils/cannon";
import { grabLogs, killLeftoverRunners, repairIfBroken } from "ba-sim/utils/defender";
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
  EAST_LAUNCHER,
  EAST_LOGS,
  EAST_OF_TRAP,
  EAST_TRAP,
  WEST_OF_HAMMER,
  HENKE_MAINSTACK,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
} from "ba-sim/tiles";

const FOODS: readonly ItemKind[] = ["crackers", "tofu", "worms"];
const MAINSTACK_FOOD = 4;
const RUNNERS = 5;
const SECOND_RUNNER = 2;
const FOURTH_RUNNER = 4;
const TRAP_CHARGES = 2;
// bad food north of the trap, which brings back runners that crash
const SAFETY_FOOD = tile(44, 29);
// the longest a run to the logs takes
const LOGS_TICKS = 30;
// where the defender stands to shoot
const BY_EGG_LAUNCHER = tile(40, 33);
// a food dropped here as the stack would eat pulls it off the trap food, and the food west of the trap brings it back
const NORTH_OF_STACK = tile(NORTH_OF_TRAP.x, NORTH_OF_TRAP.y + 3);
const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
const FIRST_SPAWN_CHECK = 30.0;
// a runner that eats during a later repair spends its charge before the repair fills the trap
const WEST_REPAIR = 31.2;
const FAKE_MULTI = 36.0;
const FAKE_MULTI_DROP = 37.2;
// 4 rather than 3 for the 51s, which may kill runners sooner
const FAKE_MULTI_FOOD = 4;
// north of the cannon, on the row where the common ss s crash stops the second runner
const NORTH_OF_CANNON = tile(38, 36);
// where a dropped food relures a runner that went west twice
// off the trap food, for a runner to eat and make room for the last spawn
const BESIDE_NORTH_FOOD = tile(46, 36);
// the last spawn check that leaves the last runner time to reach the stack
const LAST_SPAWN = 36.0;
// a held stack eats together only on its 6 second cycle, 3 seconds after a step off one of these times
const MULTI = 42.0;
const LATE_MULTI = 48.0;
const LAST_MULTI = 54.0;
// a runner this far from the food at 48.0 can't die by 54.0 after the stack, so the stack waits for it
const FAR_FROM_FOOD = 8;
const THIRTY_SIX_SECOND = 5;
// 1 red for the 18s or 24s, and 1 left loaded for the shots during the main's cape, which keeps the egg count
const FIFTY_ONE_REDS = 2;

/**
 * The defender's half of W5 54s, an east start for teaching. The mid start cape strat is strictly better, but harder to
 * execute. They dip east to lose the 18s healer without waiting for its residual path to clear, then hold the trap
 * food. A fake multi at 36.0 or a multikill later frees them to go to the egg launcher, which also lures the 36s
 * healer, and they shoot reds as it arrives. "West start" plays the west first call instead, the same for every perm.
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
      : { west, firstCall: eastStart(d), repairAt: 0 };
    yield* eachTick(() => callFiftyOne(d, choice), defend(d, choice, start));
  },
});

interface MultiChoice {
  fakeMulti: boolean;
}

interface Start {
  readonly west: boolean;
  readonly firstCall: ScriptSteps;
  readonly repairAt: number;
}

function* defend(d: DefenderApi, choice: MultiChoice, { west, firstCall, repairAt }: Start): ScriptSteps {
  yield* firstCall;
  yield* holdFood(d, FIRST_SPAWN_CHECK);
  // the last runner spawns at 30.0 only if a runner died before then
  const lastSpawned = d.game.runner(RUNNERS) !== undefined;
  if (lastSpawned) {
    yield* holdFood(d, repairAt);
    yield* repairIfDamaged(d);
  }
  yield* holdFood(d, FAKE_MULTI);
  if (lastSpawned && canFakeMulti(d, west)) {
    choice.fakeMulti = true;
    yield* fakeMultiToLauncher(d);
    return;
  }
  yield* holdFood(d, MULTI);
  if (!everyRunnerStacked(d)) {
    yield* holdForLateRunner(d);
  }
  yield* stepOffForTheMultikill(d);
  yield* killLeftoverRunners(d);
}

function* eastStart(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(0.6);
  yield* d.send(d.clicks.stock());
  yield* d.waitUntilTime(3.0);
  yield* d.send(d.clicks.walk(SAFETY_FOOD));
  yield* d.waitUntilOn(SAFETY_FOOD);
  yield* d.send(...d.clicks.drop(d.badFood), d.clicks.walk(tile(42, 29)));
  yield* d.send(d.clicks.walk(tile(42, 31)));
  yield* d.waitUntilTime(12.0);
  yield* d.send(d.clicks.walk(NORTH_OF_TRAP));
  yield* d.waitUntilTime(13.8);
  yield* d.send(...d.clicks.drop(yield* d.hearCall(), MAINSTACK_FOOD), d.clicks.walk(SHIR_MAINSTACK));
  yield* d.waitUntilTime(15.6);
  yield* d.send(...d.clicks.drop(d.badFood));
  yield* d.waitUntilTime(16.2);
  if (wentWestAndSouth(d, 1)) {
    yield* d.send(d.clicks.walk(HENKE_MAINSTACK));
  }
  yield* d.waitUntilTime(16.8);
  if (wentWestTwice(d, 1)) {
    yield* relureWestRunner(d);
  } else {
    yield* d.send(...d.clicks.drop(yield* d.hearCall(), MAINSTACK_FOOD));
    yield* d.waitUntilTime(17.4);
    yield* d.send(d.clicks.walk(tile(39, 43)));
    yield* d.waitUntilTime(19.2);
  }
  yield* grabLogs(d, EAST_LOGS);
  yield* d.send(d.clicks.walk(NORTH_OF_CANNON));
  yield* d.waitUntilTime(26.4);
  yield* letFirstRunnerEat(d);
  yield* d.send(d.clicks.walk(NORTH_OF_TRAP));
  yield* blockWestRunner(d);
  yield* d.waitUntilTime(28.8);
  yield* repairIfBroken(d);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()));
}

function* stepOffForTheMultikill(d: DefenderApi): ScriptSteps {
  const restock = yield* missingTrapFood(d);
  if (everyRunnerStacked(d) && d.time < LAST_MULTI) {
    // leaving for the launcher steps off the food too, and lures the 36s healer there
    yield* d.send(...restock, d.clicks.walk(BY_EGG_LAUNCHER));
    d.note("went to the egg launcher");
    yield* toEastLauncher(d, redPlan(d));
    yield* atTheLauncher(d);
  } else {
    yield* d.send(...restock, d.clicks.walk(EAST_OF_TRAP));
  }
}

// Returns drops of the trap food short of one per runner left, which land as the defender steps off. The food left
// counts the first call's, since the defender drops only good food there.
function* missingTrapFood(d: DefenderApi): ScriptSteps<Command[]> {
  const onTheTrap = d.game.groundAt(NORTH_OF_TRAP).filter(({ kind }) => FOODS.includes(kind)).length;
  const missing = d.game.runnersLeft - onTheTrap;
  return missing > 0 ? d.clicks.drop(yield* d.hearCall(), missing) : [];
}

// only 4 runners fit at once, so holding the food before any has died keeps the last one from spawning
function* letFirstRunnerEat(d: DefenderApi): ScriptSteps {
  if (d.game.runnersLeft < RUNNERS) {
    return;
  }
  yield* d.send(d.clicks.walk(BESIDE_NORTH_FOOD));
  yield* d.waitUntil(() => d.game.runnersLeft < RUNNERS || d.time >= LAST_SPAWN, LOGS_TICKS);
}

// A second runner that crashes west from 2 tiles east of the defender steps next to them, and a stop blocks it there. It
// ends its movement on (39,36), in sight of the trap food. From (38,36) it goes back to the mainstack and crashes again.
function* blockWestRunner(d: DefenderApi): ScriptSteps {
  const runner = d.game.runner(SECOND_RUNNER);
  const { position } = d.me;
  const headingAtDefender =
    runner !== undefined &&
    runner.target === null &&
    sameTile(runner.position, tile(position.x + 2, position.y)) &&
    runner.destination.x < runner.position.x;
  if (headingAtDefender) {
    yield* d.send(d.clicks.walk(position));
    yield* d.walkTo(NORTH_OF_TRAP);
    d.note("blocked the second runner's west crash");
  }
}

function* repairIfDamaged(d: DefenderApi): ScriptSteps {
  if (d.game.traps.east.charges < TRAP_CHARGES && d.me.count("logs") > 0) {
    yield* d.repair();
  }
}

// An east fourth runner eats the north food as soon as it lands, which crashes the others heading there. An earlier runner
// not bound for the trap arrives after the others spend its charges. A repair that ran past 36.0 is too late. After the
// west start, a last west runner comes back by the mainstack after the others have eaten.
function canFakeMulti(d: DefenderApi, west: boolean): boolean {
  const [fourthMovement] = seenMoves(d, FOURTH_RUNNER);
  const earlier = d.game.runners.filter(({ id }) => id < FOURTH_RUNNER);
  return (
    d.time === FAKE_MULTI &&
    d.game.traps.east.charges === TRAP_CHARGES &&
    fourthMovement !== "east" &&
    !(west && seenMoves(d, RUNNERS)[0] === "west") &&
    earlier.every((runner) => isStacked(runner) || isHeadingToTrap(runner))
  );
}

function* fakeMultiToLauncher(d: DefenderApi): ScriptSteps {
  yield* d.send(d.clicks.walk(NORTH_OF_STACK));
  yield* d.waitUntilTime(FAKE_MULTI_DROP);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()));
  yield* d.startWalking(WEST_OF_TRAP);
  yield* d.dropOnArrival(FAKE_MULTI_FOOD);
  yield* d.send(d.clicks.walk(BY_EGG_LAUNCHER));
  d.note("fake multi, then the egg launcher");
  yield* toEastLauncher(d, redPlan(d));
  yield* atTheLauncher(d);
  yield* killLeftoverRunners(d);
}

// The 36s on the defender with enough reds loaded means a 51.0 is possible after a fake multi, unless the collector
// called it. A multikill held until 42.0 leaves the 36s out of cannon range until too late, so it's a 54.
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

// 2 reds saved for the 36s as it reaches the cannon, or 1 after a 51p, left loaded for the shots during the main's
// cape. Spares go at the 18s or 24s whenever the launcher would hit one, which can't hurt even without a 51p.
function heardFiftyOne(p: DefenderApi): boolean {
  return heardChat(p, "51p");
}

// a shooter on the stand also holds for a teammate rezoning an rp
function redPlan(d: DefenderApi, seen?: RedTargets): RedPlan {
  const plan = {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(d) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(d, THIRTY_SIX_SECOND),
  };
  return seen === undefined ? plan : { ...plan, hold: () => holdsForRezonedRp(d, plan, seen) };
}

function healersLeft(d: DefenderApi): boolean {
  return d.game.healers.some(({ dying }) => !dying);
}

// Shoots reds from the launcher while the runners die on the stack. A crash that empties the trap sends the defender back
// to it, and other leftovers wait for the reds.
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

function* relureWestRunner(d: DefenderApi): ScriptSteps {
  yield* d.send(...d.clicks.drop(yield* d.hearCall(), MAINSTACK_FOOD - 1), d.clicks.walk(WEST_OF_HAMMER));
  yield* d.dropOnArrival(1);
  d.note("recovered a ww first runner");
}

// stands on the trap food, and repairs if earlier runners broke the trap
function* holdFood(d: DefenderApi, until: number): ScriptSteps {
  while (d.time < until) {
    if (d.game.traps.east.charges === 0) {
      yield* repairIfBroken(d);
    } else {
      yield* d.wait();
    }
  }
}

// a later multikill costs less than a runner left alone for minutes, which is the case for one spawned at 36.0
function* holdForLateRunner(d: DefenderApi): ScriptSteps {
  yield* holdFood(d, LATE_MULTI);
  const farRunner = d.game.runners.some(({ position }) => {
    return chebyshev(position, NORTH_OF_TRAP) > FAR_FROM_FOOD;
  });
  if (farRunner) {
    yield* holdFood(d, LAST_MULTI);
    d.note("multikilled at 54.0 for a runner that came late");
  } else {
    d.note("multikilled at 48.0 for a runner that crashed");
  }
}

function isStacked({ position }: RunnerView): boolean {
  return Math.abs(position.x - NORTH_OF_TRAP.x) + Math.abs(position.y - NORTH_OF_TRAP.y) === 1;
}

function isHeadingToTrap({ target }: RunnerView): boolean {
  return target !== null && sameTile(target.tile, NORTH_OF_TRAP);
}

function stackedRunners(d: DefenderApi): number {
  return d.game.runners.filter(isStacked).length;
}

function everyRunnerStacked(d: DefenderApi): boolean {
  return stackedRunners(d) === d.game.runnersLeft;
}
