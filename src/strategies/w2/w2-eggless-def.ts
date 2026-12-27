import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { collectorBlocksWest, RECOVERY_FOOD, recoverWestRunner } from "ba-sim/utils/defender";
import { seenMoves } from "ba-sim/utils/penance";
import {
  DELAY_POST_MAINSTACK,
  EAST_LOGS,
  HENKE_MAINSTACK,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  TRAIL,
  WEST_OF_RUNNER_SPAWN,
} from "ba-sim/tiles";

const TRAP_FOOD = 3;
const MAINSTACK_FOOD = 3;
// wave end times to call based on last runner's walk, main holds the check until then
const WAVE_END_BY_LAST_WALK = { s: "37.8", e: "40.2" };

/**
 * Wave 2 without egg strats. Place nw trap food and henke ms. Bump first runner for 1t if it's e or blocked w. Logs,
 * repair after a runner dies.
 * Call "s" if first runner is s so main can force an early last runner. Otherwise call the last runner's walk and wave
 * end, e.g. "e 40.2" (blocked w counts as e).
 * If coll isn't blocking, relure a w first runner and block the last runner from spawn.
 */
export default defenderScript({
  id: "w2-eggless-def",
  name: "Eggless def",
  role: "defender",
  waves: [2],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(TRAP_FOOD, HENKE_MAINSTACK);
    const solo = !collectorBlocksWest(d);
    yield* d.waitUntil(() => d.me.position.x <= TRAIL.x);
    yield* d.drop(1, d.badFood);
    const relures = () => solo && seenMoves(d, 1)[0] === "west";
    yield* d.dropOnArrival(MAINSTACK_FOOD, () => (relures() ? RECOVERY_FOOD : DELAY_POST_MAINSTACK));
    const firstRunner = d.game.runners[0];
    const forced = firstRunner?.freeMovements[0] === "south";
    if (forced) {
      d.chat("s");
    }
    if (relures()) {
      yield* recoverWestRunner(d);
    } else if (firstRunner !== undefined) {
      if (firstRunner.freeMovements[0] == "east") {
        // can also bump an e runner from the delay tile if not fast enough
        yield* d.walkTo(tile(37, 45));
        yield* d.waitUntilTime(13.8);
      } else if (firstRunner.freeMovements[0] == "west") {
        yield* d.walkTo(tile(33, 45));
        yield* d.waitUntilTime(13.8);
      }
    }
    if (solo && forced) {
      // enough time to block a w 12s runner before logs
      yield* blockFirstMovement(d, 2);
    }
    yield* d.take(EAST_LOGS, "logs");
    if (solo) {
      yield* blockFirstMovement(d, d.game.runnersTotal);
    }
    yield* d.walkTo(NORTH_OF_TRAP);
    yield* d.waitUntil(() => d.game.traps.east.charges < 2);
    yield* d.repair("east");
    if (!forced) {
      const walk = (yield* d.firstMovementOf(d.game.runnersTotal)) === "south" ? "s" : "e";
      d.chat(`${walk} ${WAVE_END_BY_LAST_WALK[walk]}`);
      yield* d.wait();
    }
  },
});

// stand west of the spawn until the runner moves or targets food. if it's w, it ends 1 tile short and still sees food
function* blockFirstMovement(d: DefenderApi, runner: number): ScriptSteps {
  yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
  yield* d.waitUntil(() => {
    const seen = d.game.runner(runner);
    return seen !== undefined && (seen.freeMovements.length > 0 || seen.target !== null);
  }, Infinity);
}
