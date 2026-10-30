import { EAST_TRAP, WAVES_ONE_TO_NINE } from "../sim/arena-layout";
import type { Direction } from "../sim/runners/runner";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { DefenderScript, ScriptSteps } from "../sim/scripting/script";
import type { Teammate } from "../sim/scripting/scripted-game";
import { chebyshev, tile, type Tile } from "../sim/tile";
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

/**
 * The 75s wave 9 strat. The defender hides from the 18s healer, sets up trap food and stall food, and repairs twice
 * before leaving at 49.8 to relure healers, while a collector renders the runners. The last 5 runners eat the stall
 * food, then multikill on the trap food. Fails to kill every runner by 75.0 in about 1 in 46 waves, mostly when runner 2
 * goes west.
 */
export function waveNineSeventyFive(stockClick = PERFECT_STOCK_CLICK): DefenderScript {
  return function* (d) {
    yield* setUpAndRepair(d, stockClick);
    const deadByFirstRepair = d.game.runners.killed;
    yield* restockTrapFood(d);
    // otherwise runners 6 and 7 reach the relure food together, and both retarget the last food before eating it
    if (deadByFirstRepair >= 3 && movedFirst(d, 6, "west") && movedFirst(d, 4, "south") && movedFirst(d, 5, "south")) {
      yield* repairOnNorthFood(d);
    } else {
      // taken back before runners search at 43.8, so none crashes when it disappears
      yield* d.waitUntilTime(43.2);
      if (!runnerNear(d, NORTH_OF_TRAP)) {
        yield* d.take(NORTH_OF_TRAP, d.call);
        d.note("took back the food north of the trap");
      }
      yield* d.waitUntilTime(43.8);
      yield* d.walkTo(NEXT_TO_TRAP);
      yield* repairAgain(d);
    }
    yield* dropLastFoodAndLeave(d);
  };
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

// repairs while standing on the food north of the trap, which holds runner 5 off it, then takes the food back
function* repairOnNorthFood(d: DefenderApi): ScriptSteps {
  yield* d.repair();
  d.note("repaired from the north food");
  yield* d.waitUntilTime(45.0);
  yield* d.take(NORTH_OF_TRAP, d.call);
}

function* repairAgain(d: DefenderApi): ScriptSteps {
  // a trap still full here, e.g. after a multikill at 31.8, loses a charge to the runner on the food north of it
  yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.time >= 49.8);
  yield* repairIfNeeded(d, "repaired the trap again");
}

function* dropLastFoodAndLeave(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(48.0);
  yield* d.walkTo(EAST_OF_TRAP);
  yield* d.waitUntilTime(49.8);
  yield* d.dropCall(1);
  yield* d.walkTo(HEALER_TRAPS);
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

// at the times a POV shows: on the north-west tile at 38.4, and drop clicks on the next tiles at 40.2 and 41.4
function* restockTrapFood(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(37.8);
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropCallOnArrival(5, () => RELURE_TILE);
  yield* d.waitUntilTime(40.2);
  yield* d.dropCallOnArrival(2, () => NORTH_OF_TRAP);
  yield* d.waitUntilTime(41.4);
  yield* d.dropCallOnArrival(1);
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
