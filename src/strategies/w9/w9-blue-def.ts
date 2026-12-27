import { defenderScript, tile, type DefenderApi, type Food, type ScriptSteps, type Tile } from "ba-sim";
import { sameTile } from "ba-sim/utils/basics";
import { EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, stockAtStart, strandedRunners } from "ba-sim/utils/defender";
import { holdsUpHealer } from "ba-sim/utils/movement";
import { hideFromHealerSpawn } from "ba-sim/utils/penance";
import {
  badBlue,
  holdTheStand,
  rpOnMe,
  OPEN_LAUNCHER_AT,
  shootDuringCapes,
  staggerLures,
  toTheLauncherStand,
} from "ba-sim/presets";
import {
  CANNON_CUBBY,
  EAST_LOGS,
  EAST_OF_TRAP,
  HENKE_MAINSTACK,
  HENKE_TRAIL,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  TWO_EAST_OF_TRAP,
  WEST_LOGS,
} from "ba-sim/tiles";
import { FOODS } from "ba-sim/mechanics";

const PLANNED_END = 78.0;

// 30s, 36s and 42s, relure these to the platform for the healer to spam
const RPS = [5, 6, 7];

/**
 * Blue wave 9 strat. Hide from the 18s and 24s, set up trap food and stall food, repair twice, leave around 49.8 to
 * relure healers while coll renders runners. Last 5 runners eat stall food, then multi on trap food.
 * Rarely misses 75.0, needs 5 or more w runners.
 */
export default defenderScript({
  id: "w9-blue-def",
  name: "Blue def",
  role: "defender",
  waves: [9],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* setUpAndRepair(d);
    yield* restockTrapFood(d);
    // when to drop the north food
    yield* d.waitUntilTime(41.4);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(43.8);
    yield* d.walkTo(EAST_OF_TRAP);
    yield* repairAgain(d);
    yield* dropLastFood(d);
    if (badBlue(d)) {
      yield* toTheLauncher(d);
    } else {
      yield* waitForRps(d);
      yield* staggerLures(d, RPS);
    }
    yield* finishRunners(d);
    // every kill is planned up to here
    yield* d.waitUntilTime(PLANNED_END);
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

const HIDING_TILE = tile(26, 45);
// south of the east cannon platform
const CANNON_PATH = tile(40, 29);
const CANNON_TURN_X = 38;

function* setUpAndRepair(d: DefenderApi): ScriptSteps {
  yield* stockAtStart(d);
  yield* setUpFood(d);
  yield* takeLogs(d);
  yield* d.walkTo(HIDING_TILE);
  yield* d.startWalking(CANNON_PATH);
  yield* hideFromHealerSpawn(d, 18.0);
  yield* d.waitUntil(() => d.me.position.x >= CANNON_TURN_X);
  if (yield* firstTwoGoEast(d)) {
    yield* softCrashSecondRunner(d);
  } else {
    yield* d.walkTo(CANNON_CUBBY);
    yield* hideFromHealerSpawn(d, 24.0);
    yield* relure(d);
  }
  yield* d.walkTo(EAST_OF_TRAP);
  yield* repairIfNeeded(d, "repaired the trap");
}

/**
 * Drop bad food under 2 trap foods next to trap, then trail on the way to Henke ms. Bad food keeps runners 2 and 3 from
 * multi'ing.
 */
function* setUpFood(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(EAST_OF_TRAP);
  yield* d.waitUntil(() => d.ticksToArrive() === 0);
  const food = yield* d.hearCall();
  yield* d.send(...d.clicks.drop(otherBadFood(d)), ...d.clicks.drop(food, 2), d.clicks.walk(HENKE_TRAIL));
  yield* d.dropOnArrival(1, HENKE_MAINSTACK);
  yield* d.dropOnArrival(5);
}

// use a different bad food than the relure (which you take back), so you're only ever 1 short for the next call. only
// use this once you've heard a call
function otherBadFood(d: DefenderApi): Food {
  return FOODS.find((food) => food !== d.heard && food !== d.badFood)!;
}

function* takeLogs(d: DefenderApi): ScriptSteps {
  yield* d.take(EAST_LOGS, "logs");
  yield* d.take(WEST_LOGS, "logs");
}

function* firstTwoGoEast(d: DefenderApi): ScriptSteps<boolean> {
  return (yield* d.firstMovementOf(1)) === "east" && (yield* d.firstMovementOf(2)) === "east";
}

const RELURE_TILE = tile(46, 38);

/**
 * Drop the last first call food nw of trap without hiding from the 24s, then wait on the relure tile. Runner 2 soft
 * crashes on it, so an e 3rd runner can't crash into a w 4th. You have 1 tick of leeway on the drop.
 * If there's no relure food to take back, leave at 31.8 to block a s runner 3 from trap food.
 */
function* softCrashSecondRunner(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, RELURE_TILE);
  yield* d.waitUntilTime(31.8);
}

/**
 * Drop the last first call food next to trap and bad food on the relure tile, stand there until 32.4. If runner 2 went
 * w, drop the bad food first.
 */
function* relure(d: DefenderApi): ScriptSteps {
  const lure = d.badFood;
  if ((yield* d.firstMovementOf(2)) === "west") {
    yield* d.startWalking(RELURE_TILE);
    yield* d.dropOnArrival(1, EAST_OF_TRAP, lure);
    yield* d.dropOnArrival(1, RELURE_TILE);
  } else {
    yield* d.startWalking(EAST_OF_TRAP);
    yield* d.dropOnArrival(1, RELURE_TILE);
    yield* d.dropOnArrival(1, null, lure);
  }
  yield* d.waitUntilTime(32.4);
  yield* d.take(RELURE_TILE, lure);
}

function* repairIfNeeded(d: DefenderApi, note: string): ScriptSteps {
  if (!d.game.traps.east.needsRepair) {
    d.note("trap already charged");
    return;
  }
  yield* d.repair();
  d.note(note);
}

const RELURE_FOOD = 2;

// on the nw tile at 38.4, drop the relure food at 40.2
function* restockTrapFood(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(37.8);
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(5, RELURE_TILE);
  yield* d.waitUntilTime(40.2);
  yield* d.dropOnArrival(RELURE_FOOD, NORTH_OF_TRAP);
}

function* repairAgain(d: DefenderApi): ScriptSteps {
  // if the trap is still full (e.g. multi at 31.8), wait for the runner on the north food to use a charge
  yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.time >= 49.8);
  yield* repairIfNeeded(d, "repaired the trap again");
}

function* dropLastFood(d: DefenderApi): ScriptSteps {
  // if call 2 is the food you dropped under trap food, you'll be 1 short
  const food = yield* d.hearCall();
  if (d.me.count(food) === 0 && d.game.groundAt(EAST_OF_TRAP).some((item) => item.kind === food)) {
    yield* d.take(EAST_OF_TRAP, food);
    d.note("took back the old bad food next to the trap");
  }
  yield* d.waitUntilTime(48.0);
  yield* d.walkTo(TWO_EAST_OF_TRAP);
  yield* d.waitUntilTime(49.8);
  yield* d.drop(1);
}

// go past the healers at trap on the way to the launcher, they may relure on you
const TO_LAUNCHER = tile(45, 28);

/**
 * Bad blue: bring your healers to the east cannon, stand by the launcher with coll, shoot reds during the cape, then
 * wait there for runners.
 */
function* toTheLauncher(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(TO_LAUNCHER);
  yield* shootFromTheStand(d);
}

function* shootFromTheStand(d: DefenderApi): ScriptSteps {
  yield* toTheLauncherStand(d);
  yield* holdTheStand(d, OPEN_LAUNCHER_AT);
  yield* shootDuringCapes(d);
}

/**
 * Wait south of the ramp until a 30s, 36s or 42s lures on you, as long as any are alive. Ignore earlier healers, they
 * mostly die to poison on time.
 */
function* waitForRps(d: DefenderApi): ScriptSteps {
  const rpsLeft = () => d.game.healers.some(({ id, dying }) => RPS.includes(id) && !dying);
  while (rpOnMe(d) === undefined && rpsLeft()) {
    const spot = waitSpot(d);
    const heading = d.me.destination !== null && sameTile(d.me.destination, spot);
    yield* sameTile(d.me.position, spot) || heading ? d.wait() : d.startWalking(spot);
  }
  if (rpOnMe(d) !== undefined) {
    d.note("def caught an rp south of the ramp");
  }
}

// south of the ramp up to the horn platform, and one tile over so you're not in its column
const RP_WAIT_TILE = tile(46, 26);
const OUT_OF_THE_WAY = tile(45, 26);

// how many steps ahead to check a lured healer, leaves a tick to step aside
const HEALER_LOOKAHEAD = 3;

// wait tile, or the one next to it while a healer on a teammate would walk through
function waitSpot(d: DefenderApi): Tile {
  const inTheWay = (on: Tile) =>
    d.game.healers.some(
      (healer) =>
        !healer.dying &&
        healer.target?.kind === "player" &&
        !sameTile(healer.target.position, d.me.position) &&
        holdsUpHealer(d, healer, on, HEALER_LOOKAHEAD),
    );
  return inTheWay(RP_WAIT_TILE) && !inTheWay(OUT_OF_THE_WAY) ? OUT_OF_THE_WAY : RP_WAIT_TILE;
}

// same as W9 Standard, planned kills come first
const LEFTOVERS_FROM = 87.0;

// feed any runners still alive, once none are dying
function* finishRunners(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => d.game.runnersLeft === 0 || strandedRunners(d, LEFTOVERS_FROM), Infinity);
  if (d.game.runnersLeft > 0) {
    d.note("fed leftover runners");
    yield* killLeftoverRunners(d);
  }
}
