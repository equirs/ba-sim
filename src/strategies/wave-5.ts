import { EAST_TRAP, LOG_SPAWNS, RUNNER_SPAWN } from "../sim/arena-layout";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { DefenderScript, ScriptSteps } from "../sim/scripting/script";
import { sameTile, tile } from "../sim/tile";
import { HENKE_MAINSTACK, NORTH_WEST_OF_TRAP } from "./henke";
import { EAST_OF_TRAP, NORTH_OF_TRAP, TRAIL } from "./tiles";

// any tile far enough north of the dispenser
const NORTH_OF_DISPENSER = tile(34, 40);
const WEST_LOGS = LOG_SPAWNS[0];
const SOUTH_WEST_OF_LOGS = tile(WEST_LOGS.x - 2, WEST_LOGS.y - 2);
const LURE = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 2);
const EMOTE_TILE = tile(EAST_TRAP.x, EAST_TRAP.y + 2);
// food under the defender while the runners wait, picked up before restocking the trap
const DECOY = tile(EAST_TRAP.x, EAST_TRAP.y + 4);
/** The last tile of a west movement, where a collector blocks the last runner so it stops a tile short. */
export const WEST_MOVEMENT_END = tile(RUNNER_SPAWN.x - 5, RUNNER_SPAWN.y);
// with 3, a fourth west runner finds the mainstack empty and eats the bad food next to it
const MAINSTACK_FOOD = 4;

/**
 * The advanced wave 5 from cape runs, which kills every runner by 45.0. A runner has to die by 30.0 for the reserve
 * to spawn then. The defender stocks late after calling, sets up on the way to the logs and the Henke mainstack, then
 * holds the trap food for a multikill at 42.0.
 */
export function capeWaveFive(stockClick = 1.2): DefenderScript {
  return function* (d) {
    yield* d.waitUntilTime(stockClick);
    yield* d.stock();
    yield* dropOnTheWayToLogs(d);
    yield* d.take(WEST_LOGS, "logs");
    yield* dropHenkeMainstack(d);
    yield* setUpTrap(d);
    const lastWentWest = yield* holdTrapFood(d);
    // a free movement ends by the cycle start, so a blocked west runner is a tile short by now
    yield* d.waitUntilTime(36.0);
    const lastUnblockedWest = lastWentWest && sameTile(d.runner(5)?.position ?? RUNNER_SPAWN, WEST_MOVEMENT_END);
    yield* d.waitUntilTime(42.0);
    yield* d.startWalking(EAST_OF_TRAP);
    if (lastUnblockedWest) {
      // the multikill breaks the trap's last charge, so a repair finishing after it charges the trap for the last runner
      yield* d.waitUntil(() => d.game.runners.list.some((runner) => runner.dying));
      yield* d.repair();
      d.note("repaired the trap");
    }
  };
}

// each drop is clicked a step before the tile it lands on, while running
function* dropOnTheWayToLogs(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_DISPENSER);
  // the path runs north to (34,37), then north-west
  yield* d.startWalking(SOUTH_WEST_OF_LOGS);
  yield* d.waitUntilOn(tile(34, 35));
  yield* d.dropCall(1);
  yield* d.waitUntilOn(tile(30, 41));
  yield* d.dropBad(1);
  yield* d.waitUntilOn(SOUTH_WEST_OF_LOGS);
}

function* dropHenkeMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(TRAIL);
  yield* d.waitUntilOn(tile(32, 46));
  yield* d.dropBad(1);
  yield* d.dropCall(MAINSTACK_FOOD, MAINSTACK_FOOD);
  yield* d.waitUntilOn(HENKE_MAINSTACK);
}

/** Drops bad food next to the trap, then a lure, and picks the bad food up again from a tile away during an emote. */
function* setUpTrap(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntilOn(tile(42, 38));
  const bad = d.badFood;
  const badFoodTile = tile(44, 36);
  yield* d.dropBad(1);
  yield* d.startWalking(LURE);
  yield* d.dropCallOnArrival(1);
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote();
  yield* d.take(badFoodTile, bad);
  d.note("picked up the bad food");
}

/**
 * Stands on trap food until 27.0, then on a decoy until 32.4, and restocks the trap food. A last west runner gets
 * food north-west of the trap first. Returns whether the last runner went west.
 */
function* holdTrapFood(d: DefenderApi): ScriptSteps<boolean> {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropCallOnArrival(1);
  yield* d.waitUntilTime(27.0);
  const decoy = d.call;
  yield* d.startWalking(DECOY);
  yield* d.dropCallOnArrival(1);
  yield* d.waitUntilTime(32.4);
  yield* d.take(DECOY, decoy);
  const lastWentWest = (yield* d.firstMovementOf(5)) === "west";
  if (lastWentWest) {
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropCallOnArrival(1);
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropCallOnArrival(3);
  } else {
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropCallOnArrival(4);
  }
  d.note("restocked the trap food");
  return lastWentWest;
}
