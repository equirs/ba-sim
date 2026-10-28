import { EAST_TRAP } from "../sim/arena-layout";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { DefenderScript, ScriptSteps } from "../sim/scripting/script";
import { chebyshev, type Tile } from "../sim/tile";
import { EAST_OF_TRAP, NORTH_OF_TRAP, SHIR_MAINSTACK, TRAIL, WEST_OF_RUNNER_SPAWN } from "./tiles";

const TRAP_FOOD = 2;
const MAINSTACK_FOOD = 4;

/**
 * Stocks, then drops trap food, a trail on the way to the Shir mainstack, and the mainstack, walking on to the next
 * tile in the same tick as each drop.
 */
function* setUp(d: DefenderApi, trapFood: Tile, next: Tile): ScriptSteps {
  yield* d.stock();
  yield* d.startWalking(trapFood);
  yield* d.dropCallOnArrival(TRAP_FOOD, () => SHIR_MAINSTACK);
  // running skips every other tile, so drop on the first tile the path stops on next to the trail
  yield* d.waitUntil(() => chebyshev(d.player.position, TRAIL) <= 1);
  yield* d.dropBad(1);
  yield* d.dropCallOnArrival(MAINSTACK_FOOD, () => next);
}

/**
 * Wave 1 from the comprehensive defender guide, solo: set up, then wait east of the trap. If both runners went east,
 * or east then west, multikill them at the trap. The guide puts trap food north of the trap, or on its centre tile
 * so that E-S doesn't hard crash.
 */
export function waveOne(trapFood: Tile = NORTH_OF_TRAP): DefenderScript {
  return function* (d) {
    yield* setUp(d, trapFood, EAST_OF_TRAP);
    yield* d.walkTo(EAST_OF_TRAP);
    const first = yield* d.firstMovementOf(1);
    const second = yield* d.firstMovementOf(2);
    if (first === "east" && (second === "east" || second === "west")) {
      yield* multikill(d, trapFood);
    }
  };
}

export const waveOneCentreFood = waveOne(EAST_TRAP);

/**
 * Wave 1 with no reactions, for any permutation: set up with centre food, stand west of the runner spawn to stop the
 * second runner going west, then stand on the trap and step off at 24.0 to multikill. The defender has to reach the
 * spawn by 14.4, and moves onto the trap between 14.4 and 16.2.
 */
export const waveOneCaveBlock: DefenderScript = function* (d) {
  yield* setUp(d, EAST_TRAP, WEST_OF_RUNNER_SPAWN);
  yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
  d.note("west of the runner spawn");
  yield* d.waitUntilTime(14.4);
  // a walk, as with shift-click, since a left-click on the food would take it
  yield* d.walkTo(EAST_TRAP);
  d.note("on the trap");
  yield* d.waitUntilTime(24.0);
  yield* d.startWalking(EAST_OF_TRAP);
};

/** Blocks the trap food until both runners wait next to it, then steps off on cycle tick 1 so they eat together. */
function* multikill(d: DefenderApi, trapFood: Tile): ScriptSteps {
  yield* d.walkTo(trapFood);
  yield* d.waitUntil(() =>
    [d.runner(1), d.runner(2)].every((runner) => runner === undefined || chebyshev(runner.position, trapFood) <= 1),
  );
  yield* d.waitForCycleTick(1);
  yield* d.startWalking(EAST_OF_TRAP);
}
