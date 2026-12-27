import { defenderScript, tile, type DefenderApi, type Direction, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import { callLateRunner } from "ba-sim/utils/calls";
import { shootDuringStall, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { grabLogs, killLeftoverRunners, splitHealersEast, stockAtStart, strandedRunners } from "ba-sim/utils/defender";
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
const TO_MAINSTACK = 12.0;
// 30s and 36s need healer's last foods and reds, put them on separate tiles
const SPLIT = { important: [5, 6], arriveBy: 55.2, holdUntil: 58.2 };
const LEFTOVERS_FROM = 72.0;

/**
 * East start. Drop trap food, loop the 6s around trap to the east wall. Henke ms, logs, drag the early healers into the
 * cubby.
 * Soft automatic multi around trap in second call. Lure the 30s and 36s east of cannon on different tiles, shoot reds.
 */
export default defenderScript({
  id: "w8-x-def",
  name: "X def",
  role: "defender",
  waves: [8],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* stockAtStart(d);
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
    // wait for main's stall, otherwise you'd empty the hopper
    yield* shootDuringStall(d, EAST_LAUNCHER);
    if (lateRunner) {
      // multi uses up the trap before the late runner spawns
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

const SIX_LOOP = [tile(47, 33), tile(47, 29)];
const FIRST_TRAP_FOOD = 3;

// drop the first trap food as the 6s comes for you, then lead it to the east wall
function* loopTheSix(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_TRAP);
  const [first, second] = SIX_LOOP as [Tile, Tile];
  yield* d.dropOnArrival(FIRST_TRAP_FOOD, first);
  yield* d.waitUntilOn(first);
  yield* d.startWalking(second);
}

const MAINSTACK_FOOD = 4;

// Drop 1 good on the Henke trail and Henke ms on the way to Shir ms, then logs. If first runner was w w, drop a bad
// food by the logs too.
function* dropMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(SHIR_MAINSTACK);
  yield* d.waitUntilOn(HENKE_TRAIL);
  yield* d.drop(1);
  yield* d.waitUntilOn(HENKE_MAINSTACK);
  yield* d.send(...d.clicks.drop(MAINSTACK_FOOD, yield* d.hearCall()), d.clicks.take(EAST_LOGS, "logs"));
  yield* d.waitUntil(() => d.me.count("logs") > 0, Infinity);
  if (wentWestTwice(d, 1)) {
    d.note("dropped a bad food for a ww first runner");
    yield* d.drop(1, d.badFood);
  }
}

const AFTER_LOGS = tile(39, 36);
const CUBBY_ROW = 38;
const CUBBY = tile(46, 41);
const CUBBY_TRAIL = tile(41, 38);

// walk toward (39,36), turn for the cubby once on its row, drop 1 good on the way
function* toTheCubby(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(AFTER_LOGS);
  yield* d.waitUntil(() => d.me.position.y <= CUBBY_ROW, Infinity);
  yield* d.startWalking(CUBBY);
  yield* d.waitUntilOn(CUBBY_TRAIL);
  yield* d.drop(1);
  yield* d.walkTo(CUBBY);
}

// with these first moves (first runner's two, second runner's one) no runner ends up south in the central chunk, so
// there's nothing to relure
const NO_RELURE_FIRSTS = ["sw", "ws", "ee", "ew", "we", "ww"];
const NO_RELURE_SECONDS = ["e", "w"];

// need to drop relure food in the cubby? yes on all but ~10.5% of perms
function dropsRelureFood(d: DefenderApi): boolean {
  return !(NO_RELURE_FIRSTS.includes(movesOf(d, 1, 2)) && NO_RELURE_SECONDS.includes(movesOf(d, 2, 1)));
}

const MOVE_LETTER: Record<Direction, string> = { south: "s", east: "e", west: "w" };

// first free movements as letters, e.g. "ws"
function movesOf(d: DefenderApi, runner: number, count: number): string {
  return seenMoves(d, runner)
    .slice(0, count)
    .map((move) => MOVE_LETTER[move])
    .join("");
}

const RELURE_FOOD_BACK = 26.4;
const WEST_OF_CUBBY = tile(45, 41);
const STEP_OUT = 36.0;
const SOUTH_OF_CUBBY = tile(46, 40);
const SOUTH_OF_CUBBY_DROP = 37.8;
const TRAP_RESTOCK = 4;
const ON_THE_TRAIL = 43.2;
const AUTO_MULTI_TILES = [tile(45, 39), tile(45, 36)];

/**
 * Drop relure food in the cubby and take it back, then step out west for the soft automatic multi: 1 south of cubby,
 * trap food (1 extra on ss s), repair, then singles down the west side of trap.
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

// both reserves are out before the multi once 2 runners die
const EARLY_DEATHS = 2;
// stay off trap food if a runner coming for it is this close
const COMING_REACH = 4;
const LATEST_RESTOCK = 42.6;

/**
 * Stay off trap food while a runner is coming for it and fewer than 2 are dead, since standing on it blocks them. The
 * second death brings out the last reserve in time for the multi.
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

function* repairIfNeeded(d: DefenderApi): ScriptSteps {
  if (d.game.traps.east.needsRepair) {
    yield* d.repair("east");
  }
}

const EARLY_STEP_OUT = 33.0;
const NORTH_EAST_OF_TRAP = tile(46, 35);
const NORTH_EAST_STACK = 6;
const STACK_DROP = 35.4;
const EAST_SIDE_WALK = 37.8;
const EAST_SIDE_TILES = [tile(46, 39), tile(46, 40), tile(46, 36)];

/**
 * No relure food: step out west earlier, stack ne of trap, then singles down the east side of trap, repair from beside
 * it.
 */
function* stackAndSlowMulti(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(EARLY_STEP_OUT);
  yield* d.walkTo(WEST_OF_CUBBY);
  yield* d.startWalking(NORTH_EAST_OF_TRAP);
  yield* d.waitUntilTime(STACK_DROP);
  // the bad food dropped on w w can be this call's good food, which leaves 1 fewer to stack
  const spare = d.me.count(yield* d.hearCall()) - EAST_SIDE_TILES.length;
  const stack = Math.min(NORTH_EAST_STACK, spare);
  // split over 2 ticks, 6 clicks in one is a bit much
  const firstDrop = Math.ceil(stack / 2);
  yield* d.dropOnArrival(firstDrop);
  yield* d.drop(stack - firstDrop);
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

// south of trap, out of the 54s's los. brings healers down the east side of cannon, on the north side they'd eat reds
// meant for the 30s and 36s
const PULL_SOUTH = tile(46, 29);
// healers this far east and south stay on the east side once you go to the launcher
const EAST_SIDE_X = 43;
const SOUTH_ENOUGH = 33;
const PULL_FROM = 46.2;
// Latest you can leave for the launcher. Healers need to settle before healer gets back, otherwise they'd be chasing
// them.
const LATEST_PULL = 51.6;

/**
 * Pull healers south of trap until they're all down the east side of cannon, so they stay there once you go to the
 * launcher.
 */
function* pullEastOfCannon(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(PULL_FROM);
  yield* d.startWalking(PULL_SOUTH);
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
