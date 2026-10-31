import { EAST_TRAP, WAVES_ONE_TO_NINE } from "../sim/arena-layout";
import type { Direction, Runner } from "../sim/runners/runner";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { DefenderScript, ScriptSteps } from "../sim/scripting/script";
import type { Teammate } from "../sim/scripting/scripted-game";
import { chebyshev, sameTile, tile, type Tile } from "../sim/tile";
import { collectorWaiting } from "./collector";
import { hideFromHealerSpawn } from "./healers";
import { HENKE_MAINSTACK, HENKE_TRAIL, NORTH_WEST_OF_TRAP } from "./henke";
import { PERFECT_STOCK_CLICK } from "./mid-start";
import { EAST_OF_TRAP, NORTH_OF_TRAP } from "./tiles";

const NEXT_TO_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y);
const SOUTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y - 1);
const [WEST_LOGS, EAST_LOGS] = WAVES_ONE_TO_NINE.logSpawns;
const HIDING_TILE = tile(26, 45);
// south of the east cannon platform
const CANNON_PATH = tile(40, 29);
const CANNON_TURN_X = 38;
const RELURE_TILE = tile(46, 38);
// where the defender relures healers to, out of render distance of the runners
const HEALER_TRAPS = tile(48, 19);
const COLLECTOR_TILE = tile(40, 33);
// by the fighter spawn cave
const SECOND_ATTACKER_START = tile(24, 46);
const LAST_RUNNER = 9;
// a runner this close to the food north of the trap at 43.2 goes on to eat it
const NEARBY = 4;
// the runners that multikill on the trap food at the end, after stalling on the relure food
const LAST_STACK = 5;
const RELURE_FOOD = 2;

/**
 * The 75s wave 9 strat. The defender hides from the 18s healer, sets up trap food and stall food, and repairs twice
 * before leaving around 49.8 to relure healers, while a collector renders the runners. The last 5 runners eat the stall
 * food, then multikill on the trap food. Fails to kill every runner by 75.0 in about 1 in 72 waves, mostly when runner 2
 * goes west, or 5 later runners do.
 */
export function waveNineSeventyFive(stockClick = PERFECT_STOCK_CLICK): DefenderScript {
  return function* (d) {
    yield* setUpAndRepair(d, stockClick);
    const deadByFirstRepair = d.game.runners.killed;
    // after an x w s s start, taking back the food north of the trap can crash the runners that target it
    const eastFood = deadByFirstRepair >= 3 && movedFirst(d, 2, "west") && movedFirst(d, 3, "south") && movedFirst(d, 4, "south");
    yield* restockTrapFood(d, eastFood ? NEXT_TO_TRAP : NORTH_OF_TRAP);
    if (eastFood) {
      yield* repairOnEastFood(d);
    } else {
      // the POV's drop click on the north food
      yield* d.waitUntilTime(41.4);
      yield* d.dropCallOnArrival(1);
      yield* repairOrBlockCrash(d);
    }
    yield* d.walkTo(HEALER_TRAPS);
  };
}

/**
 * Drops food east of the trap and repairs on it, though the trap still has a charge: 3 runners died before it first
 * broke, so the charges left are enough. Takes the food back after, and drops the last food 1 east as usual.
 */
function* repairOnEastFood(d: DefenderApi): ScriptSteps {
  yield* d.dropCallOnArrival(1);
  yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.time >= 49.8);
  yield* repairIfNeeded(d, "repaired on the food east of the trap");
  if (d.game.ground.at(NEXT_TO_TRAP).some((item) => item.kind === d.call)) {
    yield* d.take(NEXT_TO_TRAP, d.call);
  }
  yield* dropLastFood(d);
  yield* takeBackSpareRelureFood(d);
}

/** Returns the teammates the 75s strat needs: a collector rendering the runners, and a 2a to multikill a last west runner. */
export function waveNineTeammates(): Teammate[] {
  return [collectorWaiting(COLLECTOR_TILE), { start: SECOND_ATTACKER_START, role: "attacker", script: multiLastWestRunner }];
}

// stocks, sets up food, hides from the 18s healer, relures and repairs the trap
function* setUpAndRepair(d: DefenderApi, stockClick: number): ScriptSteps {
  yield* d.waitUntilTime(stockClick);
  yield* d.stock();
  yield* setUpFood(d);
  yield* takeLogs(d);
  yield* d.walkTo(HIDING_TILE);
  yield* d.startWalking(CANNON_PATH);
  yield* hideFromHealerSpawn(d, 18.0);
  yield* d.waitUntil(() => d.player.position.x >= CANNON_TURN_X);
  yield* d.walkTo(SOUTH_EAST_OF_TRAP);
  yield* relure(d);
  yield* d.walkTo(NEXT_TO_TRAP);
  yield* repairIfNeeded(d, "repaired the trap");
}

function* repairOrBlockCrash(d: DefenderApi): ScriptSteps {
  // taken back before runners search at 43.8, so none crashes when it disappears
  yield* d.waitUntilTime(43.2);
  if (!runnerNear(d, NORTH_OF_TRAP)) {
    yield* d.take(NORTH_OF_TRAP, d.call);
    d.note("took back the food north of the trap");
  }
  yield* d.waitUntilTime(43.8);
  if (crashingNextToTrap(d)) {
    yield* blockCrashThenRepair(d);
    return;
  }
  yield* d.walkTo(NEXT_TO_TRAP);
  yield* repairAgain(d);
  yield* dropLastFood(d);
  yield* takeBackSpareRelureFood(d);
}

// a runner whose food was eaten on the way to the tile east of the trap, still walking there to hard crash
function crashingNextToTrap(d: DefenderApi): boolean {
  return d.game.runners.list.some(
    (runner) => !runner.dying && runner.target === null && sameTile(runner.destination, NEXT_TO_TRAP),
  );
}

/**
 * Stands south of the crashing runner, so a south crash walk can't take it out of lure range and it retargets the relure
 * food instead. Repairs only once the runner on the north trap food has died, which leaves both charges for the rest.
 */
function* blockCrashThenRepair(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(SOUTH_EAST_OF_TRAP);
  d.note("blocked a crash south");
  yield* dropLastFood(d);
  yield* d.waitUntil(() => !d.game.runners.list.some((runner) => runner.dying || targetsNorthFood(runner)));
  yield* d.walkTo(NEXT_TO_TRAP);
  yield* repairIfNeeded(d, "repaired the trap after the north food");
}

function targetsNorthFood(runner: Runner): boolean {
  return runner.target !== null && sameTile(runner.target.tile, NORTH_OF_TRAP);
}

function* repairAgain(d: DefenderApi): ScriptSteps {
  // a trap still full here, e.g. after a multikill at 31.8, loses a charge to the runner on the food north of it
  yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.time >= 49.8);
  yield* repairIfNeeded(d, "repaired the trap again");
}

function* dropLastFood(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(48.0);
  yield* d.walkTo(EAST_OF_TRAP);
  yield* d.waitUntilTime(49.8);
  yield* d.dropCall(1);
}

/**
 * Takes back one of the two relure foods when a runner died early and only four are left, since a spare one holds a
 * runner back from the last multikill. Leaves it if a runner already ate one.
 */
function* takeBackSpareRelureFood(d: DefenderApi): ScriptSteps {
  const { runners } = d.game;
  const left = runners.counts.total - runners.killed - runners.list.filter((runner) => runner.dying).length;
  if (left > LAST_STACK - 1) {
    return;
  }
  yield* d.walkTo(RELURE_TILE);
  if (d.game.ground.at(RELURE_TILE).filter((item) => item.kind === d.call).length === RELURE_FOOD) {
    yield* d.take(RELURE_TILE, d.call);
    d.note("took back a relure food");
  }
}

// drops trap food next to the trap, then a trail on the way to the Henke mainstack
function* setUpFood(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NEXT_TO_TRAP);
  yield* d.dropCallOnArrival(4, () => HENKE_TRAIL);
  yield* d.dropCallOnArrival(1, () => HENKE_MAINSTACK);
  yield* d.dropCallOnArrival(4);
}

function* takeLogs(d: DefenderApi): ScriptSteps {
  yield* d.take(EAST_LOGS, "logs");
  yield* d.take(WEST_LOGS, "logs");
}

// stands on the relure tile until 32.4, with bad food there from 30.0 if the trap is broken by then
function* relure(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(RELURE_TILE);
  const second = yield* d.firstMovementOf(2);
  // these runners leave the trap charged at 30.0
  const trapCharged = second === "west" || (second === "east" && (yield* d.firstMovementOf(1)) === "east");
  yield* d.waitUntilTime(30.0);
  if (trapCharged) {
    yield* d.waitUntilTime(32.4);
    return;
  }
  const lure = d.badFood;
  yield* d.dropBad(1);
  yield* d.waitUntilTime(32.4);
  yield* d.take(RELURE_TILE, lure);
}

// at the times a POV shows: on the north-west tile at 38.4, and the relure food drop click at 40.2
function* restockTrapFood(d: DefenderApi, next: Tile): ScriptSteps {
  yield* d.waitUntilTime(37.8);
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropCallOnArrival(5, () => RELURE_TILE);
  yield* d.waitUntilTime(40.2);
  yield* d.dropCallOnArrival(RELURE_FOOD, () => next);
}

function* repairIfNeeded(d: DefenderApi, note: string): ScriptSteps {
  if (!d.game.traps.east.needsRepair) {
    d.note("trap already charged");
    return;
  }
  yield* d.repair();
  d.note(note);
}

function movedFirst(d: DefenderApi, n: number, direction: Direction): boolean {
  return d.game.runners.byId(n)?.freeMovements[0] === direction;
}

function runnerNear(d: DefenderApi, at: Tile): boolean {
  return d.game.runners.list.some((runner) => !runner.dying && chebyshev(runner.position, at) <= NEARBY);
}

// stands on the north-west trap food from when the last runner goes west, and steps off at 72.0 for a multikill
const multiLastWestRunner: DefenderScript = function* (a) {
  if ((yield* a.firstMovementOf(LAST_RUNNER)) !== "west") {
    return;
  }
  yield* a.walkTo(NORTH_WEST_OF_TRAP);
  a.note("2a holding the trap food");
  yield* a.waitUntilTime(72.0);
  yield* a.startWalking(tile(NORTH_WEST_OF_TRAP.x - 1, NORTH_WEST_OF_TRAP.y + 1));
};
