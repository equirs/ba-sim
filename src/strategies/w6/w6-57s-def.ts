import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { shootDuringStall, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { midStart } from "ba-sim/utils/defender";
import { hideFromHealerSpawn } from "ba-sim/utils/penance";
import { LURE } from "ba-sim/presets";
import { EAST_LAUNCHER, EAST_OF_TRAP, EAST_TRAP, NEXT_TO_TRAP, NORTH_WEST_OF_TRAP } from "ba-sim/tiles";

const NORTH_OF_LURE = tile(LURE.x, LURE.y + 2);
const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
// out of sight of the healer spawn
const HIDING_TILE = tile(42, 31);
const EAST_CANNON = tile(40, 33);
// the stock holds 9 of the call, all dropped before it changes
const MAINSTACK_FOOD = 3;

/**
 * The 57s wave 6 strat, which kills every runner by 57.0. It uses the mid start, then hides from the
 * healers that spawn at 36.0 and 42.0, so they lure onto teammates instead, and shoots during the main's cape.
 *
 * Fails rarely, when four of runners 2 to 6 go west.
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
    yield* d.dropOnArrival(1, NEXT_TO_TRAP);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(25.8);
    yield* d.startWalking(EAST_OF_TRAP);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(27.6);
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(31.8);
    yield* d.startWalking(HIDING_TILE);
    yield* hideFromHealerSpawn(d, 36.0);
    yield* d.repair();
    d.note("repaired the trap");
    yield* d.waitUntilTime(40.8);
    yield* d.startWalking(HIDING_TILE);
    yield* hideFromHealerSpawn(d, 42.0);
    yield* restockTrapFood(d);
    yield* d.walkTo(EAST_CANNON);
    yield* shootDuringStall(d, EAST_LAUNCHER);
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

/** Drops the last runner's trap food north-west of the trap, or west of it for a west runner. */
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
