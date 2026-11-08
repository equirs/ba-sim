import { defenderScript } from "ba-sim";
import {
  DELAY_POST_MAINSTACK,
  EAST_LOGS,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  TRAIL,
} from "ba-sim/tiles";

const TRAP_FOOD = 3;
const MAINSTACK_FOOD = 3;

/**
 * Wave 2 without egg strats. Places nw trap food and shir ms.
 * Bumps first runner for 1t if e.
 * Grabs logs and repairs after a runner dies.
 */
export default defenderScript({
  id: "w2-eggless-def",
  name: "W2 eggless def",
  role: "defender",
  waves: [2],
  *run(d) {
    yield* d.stock();
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(TRAP_FOOD, SHIR_MAINSTACK);
    yield* d.waitUntil(() => d.me.position.x <= TRAIL.x);
    yield* d.drop(1, d.badFood);
    yield* d.dropOnArrival(MAINSTACK_FOOD, DELAY_POST_MAINSTACK);
    // can bump an e runner from here. (37, 45) allows moving out sooner (at 13.8)
    const firstRunner = d.game.runners[0];
    if (firstRunner !== undefined && firstRunner.freeMovements[0] == "east") {
      yield* d.waitUntilTime(15.0);
    }
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(NORTH_OF_TRAP);
    yield* d.waitUntil(() => d.game.traps.east.charges < 2);
    yield* d.repair("east");
  },
});
