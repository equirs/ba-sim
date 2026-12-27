import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { shootDuringStall, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { midStart } from "ba-sim/utils/defender";
import { hideFromHealerSpawn } from "ba-sim/utils/penance";
import { LURE } from "ba-sim/presets";
import {
  CANNON_CUBBY,
  EAST_CANNON,
  EAST_LAUNCHER,
  EAST_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  TWO_EAST_OF_TRAP,
  WEST_OF_TRAP,
} from "ba-sim/tiles";

const NORTH_OF_LURE = tile(LURE.x, LURE.y + 2);
// stock gives 9 of the call, drop them all before it changes
const MAINSTACK_FOOD = 3;

/**
 * 57s wave 6 strat. Mid start, then hide from the 36s and 42s so they lure on teammates. Shoot during the main's cape.
 * Rarely fails, needs 4 of runners 2 to 6 to go w.
 */
export default defenderScript({
  id: "w6-57s-def",
  name: "57s def",
  role: "defender",
  waves: [6],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* midStart(d, MAINSTACK_FOOD, () => NORTH_OF_LURE);
    yield* d.dropOnArrival(1, EAST_OF_TRAP);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(25.8);
    yield* d.startWalking(TWO_EAST_OF_TRAP);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(27.6);
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(31.8);
    yield* d.startWalking(CANNON_CUBBY);
    yield* hideFromHealerSpawn(d, 36.0);
    yield* d.repair();
    d.note("repaired the trap");
    yield* d.waitUntilTime(40.8);
    yield* d.startWalking(CANNON_CUBBY);
    yield* hideFromHealerSpawn(d, 42.0);
    yield* restockTrapFood(d);
    yield* d.walkTo(EAST_CANNON);
    yield* shootDuringStall(d, EAST_LAUNCHER);
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

/** Drop the last runner's trap food nw of trap, or west of it if the runner is w. */
function* restockTrapFood(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  if ((yield* d.firstMovementOf(6)) === "west") {
    yield* d.dropOnArrival(1, WEST_OF_TRAP);
    yield* d.dropOnArrival(3);
  } else {
    yield* d.dropOnArrival(4);
  }
  d.note("restocked the trap food");
}
