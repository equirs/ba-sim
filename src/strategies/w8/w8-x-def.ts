import { defenderScript, tile, type DefenderApi, type Direction, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import { callLateRunner } from "ba-sim/utils/calls";
import { shootDuringStall, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { grabLogs, killLeftoverRunners, splitHealersEast, strandedRunners } from "ba-sim/utils/defender";
import { seenMoves, wentWestTwice } from "ba-sim/utils/penance";
import { follows } from "ba-sim/presets";
import {
  EAST_LAUNCHER,
  EAST_LOGS,
  EAST_OF_TRAP,
  HENKE_MAINSTACK,
  HENKE_TRAIL,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
} from "ba-sim/tiles";

const TOWARD_DISPENSER = tile(33, 16);
// the 6s comes for the defender on the trap food, and loops around it to wait by the east wall for its foods
const SIX_LOOP = [tile(47, 33), tile(47, 29)];
const FIRST_TRAP_FOOD = 3;
const TO_MAINSTACK = 12.0;
const MAINSTACK_FOOD = 4;
// the click after the logs, toward the cubby once on its row
const AFTER_LOGS = tile(39, 36);
const CUBBY_ROW = 38;
const CUBBY = tile(46, 41);
// the good food on the way to the cubby
const CUBBY_TRAIL = tile(41, 38);
// a first runner's first moves and the second runner's first that leave no south runner in the central chunk, so the
// defender drops no relure food in the cubby
const NO_RELURE_FIRSTS = ["sw", "ws", "ee", "ew", "we", "ww"];
const NO_RELURE_SECONDS = ["e", "w"];
const RELURE_FOOD_BACK = 26.4;
// a step west out of the cubby sets up the soft automatic multikill
const WEST_OF_CUBBY = tile(45, 41);
const STEP_OUT = 36.0;
const EARLY_STEP_OUT = 33.0;
const SOUTH_OF_CUBBY = tile(46, 40);
const SOUTH_OF_CUBBY_DROP = 37.8;
const TRAP_RESTOCK = 4;
// both reserve runners come out before the multikill once two runners die
const EARLY_DEATHS = 2;
// how far from the trap food a runner coming for it holds the defender off
const COMING_REACH = 4;
const LATEST_RESTOCK = 42.6;
const ON_THE_TRAIL = 43.2;
const AUTO_MULTI_TILES = [tile(45, 39), tile(45, 36)];
// without the relure food: the stack north-east of the trap, then single foods down the east side
const NORTH_EAST_OF_TRAP = tile(46, 35);
const NORTH_EAST_STACK = 6;
const STACK_DROP = 35.4;
const EAST_SIDE_WALK = 37.8;
const EAST_SIDE_TILES = [tile(46, 39), tile(46, 40), tile(46, 36)];
// South of the trap and out of the 54s spawn's sight. Healers following the defender come down the cannon's east side,
// not its north side, where they'd take reds the 30s and 36s need
const PULL_SOUTH = tile(46, 29);
// followers this far east and south stay east of the cannon once the defender goes to the launcher
const EAST_SIDE_X = 43;
const SOUTH_ENOUGH = 33;
const PULL_FROM = 46.2;
// The latest the defender leaves for the launcher: the healers it pulls must have settled by the healer player's return,
// or the player's feeds chase them
const LATEST_PULL = 51.6;
// the 30s and 36s need the healer player's last foods and the reds, on tiles of their own
const SPLIT = { important: [5, 6], arriveBy: 55.2, holdUntil: 58.2 };
const LEFTOVERS_FROM = 72.0;

/**
 * Wave 8 X, an east start. Drops trap food while the 6s comes for the defender, loops it around the trap to the east
 * wall for the healer player. Then takes it west to a Henke mainstack, takes logs and drags the early healers back into
 * the cubby. Sets up a soft automatic multikill around the trap in the second call, relures the 30s and 36s east of the
 * cannon on different tiles, and shoots reds.
 */
export default defenderScript({
  id: "w8-x-def",
  name: "X def",
  role: "defender",
  waves: [8],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // an insta's first tick has no call to make, so the defender steps toward the dispenser first
    yield* d.send(d.clicks.walk(TOWARD_DISPENSER));
    yield* d.stock();
    yield* loopTheSix(d);
    yield* d.waitUntilTime(TO_MAINSTACK);
    yield* dropMainstack(d);
    yield* toTheCubby(d);
    if (dropsRelureFood(d)) {
      yield* relureAndSlowMulti(d);
    } else {
      yield* stackAndSlowMulti(d);
    }
    yield* pullEastOfCannon(d);
    const lateRunner = callLateRunner(d);
    yield* splitHealersEast(d, SPLIT);
    yield* d.send(d.clicks.openLauncher(EAST_LAUNCHER));
    // reds before the main's stall would empty the hopper
    yield* shootDuringStall(d, EAST_LAUNCHER);
    if (lateRunner) {
      // the multikill uses up the trap before the late runner spawns
      yield* grabLogs(d, EAST_LOGS);
      const others = () => d.game.runners.filter(({ id }) => id < d.game.runnersTotal);
      yield* d.waitUntil(() => others().every(({ dying }) => dying), Infinity);
    }
    const due = () => lateRunner || strandedRunners(d, LEFTOVERS_FROM);
    yield* d.waitUntil(() => due() || d.game.runnersLeft === 0, Infinity);
    if (d.game.runnersLeft > 0) {
      d.note("fed leftover runners");
      yield* killLeftoverRunners(d);
    }
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

// drops the first trap food as the 6s comes for the defender, then leads it around to the east wall
function* loopTheSix(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_TRAP);
  const [first, second] = SIX_LOOP as [Tile, Tile];
  yield* d.dropOnArrival(FIRST_TRAP_FOOD, first);
  yield* d.waitUntilOn(first);
  yield* d.send(d.clicks.walk(second));
}

// Drops a good food on the Henke trail and the Henke mainstack on the way to the Shir mainstack, then takes logs. A
// first runner that went west twice gets a bad food beside the logs, since the last good one goes on the cubby trail.
function* dropMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(SHIR_MAINSTACK);
  yield* d.waitUntilOn(HENKE_TRAIL);
  yield* d.drop(1);
  yield* d.waitUntilOn(HENKE_MAINSTACK);
  yield* d.send(...d.clicks.drop(yield* d.hearCall(), MAINSTACK_FOOD), d.clicks.take(EAST_LOGS, "logs"));
  yield* d.waitUntil(() => d.me.count("logs") > 0, Infinity);
  if (wentWestTwice(d, 1)) {
    d.note("dropped a bad food for a ww first runner");
    yield* d.drop(1, d.badFood);
  }
}

// walks toward (39,36), turns for the cubby on its row and drops a good food on the way
function* toTheCubby(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(AFTER_LOGS);
  yield* d.waitUntil(() => d.me.position.y <= CUBBY_ROW, Infinity);
  yield* d.send(d.clicks.walk(CUBBY));
  yield* d.waitUntilOn(CUBBY_TRAIL);
  yield* d.drop(1);
  yield* d.walkTo(CUBBY);
}

const MOVE_LETTER: Record<Direction, string> = { south: "s", east: "e", west: "w" };

// a runner's first free movements as letters, e.g. "ws"
function movesOf(d: DefenderApi, runner: number, count: number): string {
  return seenMoves(d, runner)
    .slice(0, count)
    .map((move) => MOVE_LETTER[move])
    .join("");
}

// Whether the defender drops the relure food in the cubby: not when no south runner comes into the central chunk, about
// 10.5% of perms
function dropsRelureFood(d: DefenderApi): boolean {
  return !(NO_RELURE_FIRSTS.includes(movesOf(d, 1, 2)) && NO_RELURE_SECONDS.includes(movesOf(d, 2, 1)));
}

/**
 * Drops the relure food in the cubby and takes it back, then steps out west for the soft automatic multikill. That
 * takes a food south of the cubby, the trap food (one more on ss s), a repair, and single foods down the trap's west
 * side.
 */
function* relureAndSlowMulti(d: DefenderApi): ScriptSteps {
  yield* d.drop(1, d.badFood);
  yield* d.waitUntilTime(RELURE_FOOD_BACK);
  yield* d.take(CUBBY, d.badFood);
  const extra = movesOf(d, 1, 2) === "ss" && movesOf(d, 2, 1) === "s" ? 1 : 0;
  yield* d.waitUntilTime(STEP_OUT);
  yield* d.walkTo(WEST_OF_CUBBY);
  yield* d.startWalking(SOUTH_OF_CUBBY);
  yield* d.waitUntilTime(SOUTH_OF_CUBBY_DROP);
  yield* d.dropOnArrival(1, null);
  yield* letRunnersEat(d);
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropOnArrival(TRAP_RESTOCK + extra);
  yield* repairIfNeeded(d);
  yield* d.waitUntilTime(ON_THE_TRAIL);
  for (const at of AUTO_MULTI_TILES) {
    yield* d.startWalking(at);
    yield* d.dropOnArrival(1);
  }
}

/**
 * Without the relure food, steps out west earlier, stacks food north-east of the trap, then drops single foods down the
 * trap's east side and repairs from beside it.
 */
function* stackAndSlowMulti(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(EARLY_STEP_OUT);
  yield* d.walkTo(WEST_OF_CUBBY);
  yield* d.startWalking(NORTH_EAST_OF_TRAP);
  yield* d.waitUntilTime(STACK_DROP);
  // the bad food for a ww first runner can turn out to be this call's, which leaves one fewer for the stack
  const spare = d.me.count(yield* d.hearCall()) - EAST_SIDE_TILES.length;
  yield* d.dropOnArrival(Math.min(NORTH_EAST_STACK, spare));
  yield* d.waitUntilTime(EAST_SIDE_WALK);
  const [onTheWay, south, north] = EAST_SIDE_TILES as [Tile, Tile, Tile];
  yield* d.startWalking(south);
  yield* d.waitUntilOn(onTheWay);
  yield* d.drop(1);
  yield* d.dropOnArrival(1, north);
  yield* d.dropOnArrival(1, EAST_OF_TRAP);
  yield* d.walkTo(EAST_OF_TRAP);
  yield* repairIfNeeded(d);
}

/**
 * Waits off the trap food while a runner comes for it before the second death, which brings out the last reserve runner
 * in time for the multikill. A defender standing on it blocks the runners.
 */
function* letRunnersEat(d: DefenderApi): ScriptSteps {
  const coming = () =>
    d.game.runners.some(
      ({ dying, position, target }) =>
        !dying &&
        chebyshev(position, NORTH_OF_TRAP) <= COMING_REACH &&
        target !== null &&
        sameTile(target.tile, NORTH_OF_TRAP),
    );
  if (d.game.runnersKilled < EARLY_DEATHS && coming()) {
    d.note("let runners reach the trap food");
  }
  yield* d.waitUntil(() => d.game.runnersKilled >= EARLY_DEATHS || !coming() || d.time >= LATEST_RESTOCK, Infinity);
}

/**
 * Pulls the healers following the defender south of the trap until they've all come down the cannon's east side, so
 * they stay there once the defender goes to the launcher.
 */
function* pullEastOfCannon(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(PULL_FROM);
  yield* d.send(d.clicks.walk(PULL_SOUTH));
  const behind = () =>
    d.game.healers.some(
      (healer) =>
        !healer.dying && follows(d, healer) && (healer.position.x < EAST_SIDE_X || healer.position.y > SOUTH_ENOUGH),
    );
  yield* d.waitUntil(
    () => (sameTile(d.me.position, PULL_SOUTH) && !behind()) || d.time >= LATEST_PULL - TICK / 2,
    Infinity,
  );
}

function* repairIfNeeded(d: DefenderApi): ScriptSteps {
  if (d.game.traps.east.needsRepair) {
    yield* d.repair("east");
  }
}
