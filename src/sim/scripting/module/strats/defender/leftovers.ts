import type { DefenderApi, ScriptSteps, Tile } from "../../core/api";
import { EAST_LOGS, EAST_OF_TRAP, NORTH_OF_TRAP } from "../../tiles";

// how long to wait for a dropped food to kill before dropping another
const RECOVERY_TICKS = 25;
// the longest a run to the logs takes
const LOGS_TICKS = 30;

/** Takes logs from the tile, waiting for them to land, since another click on that tick would cancel them. */
export function* grabLogs(d: DefenderApi, at: Tile): ScriptSteps {
  yield* d.send(d.clicks.take(at, "logs"));
  yield* d.waitUntil(() => d.me.count("logs") > 0 || d.me.idle, LOGS_TICKS);
}

/** Repairs the east trap once it has no charges, fetching logs first from the tile if needed. */
export function* repairIfBroken(d: DefenderApi, logs: Tile = EAST_LOGS): ScriptSteps {
  if (d.game.traps.east.charges > 0) {
    return;
  }
  if (d.me.count("logs") === 0) {
    yield* grabLogs(d, logs);
  }
  yield* d.repair();
  d.note(d.game.traps.east.charges > 0 ? "repaired the trap" : "couldn't repair the trap");
}

/**
 * Repairs the east trap and feeds it again while runners are left, e.g. after a crash or a multikill breaks the trap
 * before every runner dies. `logs` is where the repair's logs spawn, e.g. (30,46) on wave 10.
 */
export function* killLeftoverRunners(d: DefenderApi, logs: Tile = EAST_LOGS): ScriptSteps {
  while (d.game.runnersLeft > 0) {
    yield* d.waitUntil(() => d.game.runnersLeft === 0 || d.game.traps.east.charges === 0, RECOVERY_TICKS);
    if (d.game.runnersLeft > 0) {
      yield* repairIfBroken(d, logs);
      if (d.me.count(yield* d.hearCall()) === 0) {
        yield* d.stock();
      }
      yield* d.walkTo(NORTH_OF_TRAP);
      // stepping off lets the runners reach the food
      yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(EAST_OF_TRAP));
    }
  }
}
