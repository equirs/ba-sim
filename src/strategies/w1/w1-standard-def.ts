import { chebyshev, defenderScript, type DefenderApi, type ScriptSteps } from "ba-sim";
import { seenMoves } from "ba-sim/strats";
import { EAST_OF_TRAP, EAST_TRAP, SHIR_MAINSTACK, TRAIL, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

const TRAP_FOOD = 2;
const MAINSTACK_FOOD = 2;

/**
 * Drop center food so first runner e does not require bumping.
 * Second runner needs to be blocked if w. Coll usually does this, but if not, the def has time to do it.
 * Holds the trap for a multikill only on e e.
 */
export default defenderScript({
  id: "w1-standard-def",
  name: "Standard def",
  role: "defender",
  waves: [1],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    yield* d.startWalking(EAST_TRAP);
    yield* d.dropOnArrival(TRAP_FOOD, SHIR_MAINSTACK);
    // running skips every other tile, so drop on the first tile the path stops on next to the trail
    yield* d.waitUntil(() => chebyshev(d.me.position, TRAIL) <= 1);
    yield* d.drop(1, d.badFood);
    yield* d.dropOnArrival(MAINSTACK_FOOD);
    yield* d.waitUntilTime(12.0);
    const coll = d.game.players("collector")[0];
    if (coll === undefined || chebyshev(coll.position, WEST_OF_RUNNER_SPAWN) > 5) {
      // collector isn't nearby to block, so def will just do it
      yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
      d.note("west of the runner spawn");
      yield* d.waitUntilTime(14.4);
    }
    if (!(yield* needsMultikill(d))) {
      yield* d.walkTo(EAST_OF_TRAP);
      return;
    }
    yield* d.walkTo(EAST_TRAP);
    d.note("on the trap");
    yield* d.waitUntilTime(24.0);
    yield* d.startWalking(EAST_OF_TRAP);
  },
});

// Returns whether the runners go e e, where a west for the second runner counts as east since it's blocked (user).
// Waits for the second runner's first move once the first went east.
function* needsMultikill(d: DefenderApi): ScriptSteps<boolean> {
  if (seenMoves(d, 1)[0] !== "east") {
    return false;
  }
  yield* d.waitUntil(() => seenMoves(d, 2).length > 0, Infinity);
  return seenMoves(d, 2)[0] !== "south";
}
