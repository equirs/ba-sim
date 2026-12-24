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
const LAST_RUNNER = 3;
// the wave end the main holds the check for by the last runner's walk, which the defender calls with it
const WAVE_END_BY_LAST_WALK = { s: "37.8", e: "40.2" };

/**
 * Wave 2 without egg strats. Places nw trap food and henke ms. Bumps first runner for 1t along its path to the trap if
 * e or blocked w. Grabs logs and repairs after a runner dies. Calls "s" for a south first runner, the main's cue to
 * force an early last runner. Without that force, calls the last runner's walk and the wave end, e.g. "e 40.2", where a
 * blocked west counts as east. Without a collector blocking west runners (e.g. an idle one), does Henke's west runner
 * relure for a first west runner and blocks the last runner's first movement west of the spawn.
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
      // the defender has time to stop a west 12s runner a tile short before the logs
      yield* blockFirstMovement(d, 2);
    }
    yield* d.take(EAST_LOGS, "logs");
    if (solo) {
      yield* blockFirstMovement(d, LAST_RUNNER);
    }
    yield* d.walkTo(NORTH_OF_TRAP);
    yield* d.waitUntil(() => d.game.traps.east.charges < 2);
    yield* d.repair("east");
    if (!forced) {
      const walk = (yield* d.firstMovementOf(LAST_RUNNER)) === "south" ? "s" : "e";
      d.chat(`${walk} ${WAVE_END_BY_LAST_WALK[walk]}`);
      yield* d.wait();
    }
  },
});

// Stands west of the spawn until the runner takes its first movement or targets food. A west one then ends its movement
// a tile short, still in sight of food.
function* blockFirstMovement(d: DefenderApi, runner: number): ScriptSteps {
  yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
  yield* d.waitUntil(() => {
    const seen = d.game.runner(runner);
    return seen !== undefined && (seen.freeMovements.length > 0 || seen.target !== null);
  }, Infinity);
}
