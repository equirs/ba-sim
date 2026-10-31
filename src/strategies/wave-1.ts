import { EAST_TRAP } from "../sim/arena-layout";
import { defenderScript } from "../sim/scripting/script-info";
import { chebyshev } from "../sim/tile";
import { EAST_OF_TRAP, SHIR_MAINSTACK, TRAIL, WEST_OF_RUNNER_SPAWN } from "./tiles";

const TRAP_FOOD = 2;
const MAINSTACK_FOOD = 4;

/**
 * Wave 1 with no reactions, for any permutation: stock, drop centre trap food, a trail and the Shir mainstack, stand
 * west of the runner spawn to stop the second runner going west, then stand on the trap and step off at 24.0 to
 * multikill. The defender has to reach the spawn by 14.4, and moves onto the trap between 14.4 and 16.2.
 */
export const waveOneCaveBlock = defenderScript({
  id: "w1-cave-block",
  name: "Cave block",
  role: "defender",
  waves: [1],
  params: {},
  create() {
    return function* (d) {
      yield* d.stock();
      yield* d.startWalking(EAST_TRAP);
      yield* d.dropCallOnArrival(TRAP_FOOD, () => SHIR_MAINSTACK);
      // running skips every other tile, so drop on the first tile the path stops on next to the trail
      yield* d.waitUntil(() => chebyshev(d.me.position, TRAIL) <= 1);
      yield* d.dropBad(1);
      yield* d.dropCallOnArrival(MAINSTACK_FOOD, () => WEST_OF_RUNNER_SPAWN);
      yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
      d.note("west of the runner spawn");
      yield* d.waitUntilTime(14.4);
      // a walk, as with shift-click, since a left-click on the food would take it
      yield* d.walkTo(EAST_TRAP);
      d.note("on the trap");
      yield* d.waitUntilTime(24.0);
      yield* d.startWalking(EAST_OF_TRAP);
    };
  },
});
