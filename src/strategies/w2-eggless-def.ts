import { defenderScript, tile } from "ba-sim";
import {
  DELAY_POST_MAINSTACK,
  EAST_LOGS,
  HENKE_MAINSTACK,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  TRAIL,
} from "ba-sim/tiles";

const TRAP_FOOD = 3;
const MAINSTACK_FOOD = 3;

/**
 * Wave 2 without egg strats. Places nw trap food and henke ms.
 * Bumps first runner for 1t along its path to the trap if e or blocked w.
 * Grabs logs and repairs after a runner dies.
 */
export default defenderScript({
  id: "w2-eggless-def",
  name: "W2 eggless def",
  role: "defender",
  waves: [2],
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(TRAP_FOOD, HENKE_MAINSTACK);
    yield* d.waitUntil(() => d.me.position.x <= TRAIL.x);
    yield* d.drop(1, d.badFood);
    yield* d.dropOnArrival(MAINSTACK_FOOD, DELAY_POST_MAINSTACK);
    const firstRunner = d.game.runners[0];
    if (firstRunner !== undefined) {
      if (firstRunner.freeMovements[0] == "east") {
        // can also bump an e runner from the delay tile if not fast enough
        yield* d.walkTo(tile(37, 45));
        yield* d.waitUntilTime(13.8);
      } else if (firstRunner.freeMovements[0] == "west") {
        // TODO recover unblocked west. this script assumes coll is blocking
        yield* d.walkTo(tile(33, 45));
        yield* d.waitUntilTime(13.8);
      }
    }
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(NORTH_OF_TRAP);
    yield* d.waitUntil(() => d.game.traps.east.charges < 2);
    yield* d.repair("east");
  },
});
