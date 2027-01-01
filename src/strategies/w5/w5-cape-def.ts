import { defenderScript, tile, type DefenderApi, type Food, type ScriptSteps } from "ba-sim";
import { sameTile } from "ba-sim/utils/basics";
import { killLeftoverRunners, midStart, PICKUP_FOOD_TILE, strandedRunners } from "ba-sim/utils/defender";
import {
  EAST_TRAP,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  RUNNER_SPAWN,
  TWO_EAST_OF_TRAP,
  WEST_MOVEMENT_END,
} from "ba-sim/tiles";

const EMOTE_TILE = tile(EAST_TRAP.x, EAST_TRAP.y + 2);
// with 3, a w 4th runner finds no ms and eats the bad food next to it
const MAINSTACK_FOOD = 4;
// multi is over by now
const LEFTOVERS_FROM = 48.0;

/**
 * Advanced wave 5 strat, runners die by 45.0. One has to die by 30.0 to bring out the reserve.
 * Stock after calling, set up on the way to logs and Henke ms, stand on trap food until a 42.0 multi. Main extends the
 * first call to 39.0, an attacker blocks a w last runner.
 */
export default defenderScript({
  id: "w5-cape-def",
  name: "Cape def",
  role: "defender",
  waves: [5],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    const pickupFood = yield* midStart(d, MAINSTACK_FOOD, () => EMOTE_TILE);
    yield* pickUpFood(d, pickupFood);
    const { lastWentWest, firstCall, missing } = yield* standOnTrapFood(d);
    // free movement ends here, so a blocked w runner is a tile short
    yield* d.waitUntilTime(36.0);
    const lastUnblockedWest =
      lastWentWest && sameTile(d.game.runner(d.game.runnersTotal)?.position ?? RUNNER_SPAWN, WEST_MOVEMENT_END);
    if (missing > 0) {
      // no call right after it changes
      yield* d.waitUntil(() => d.heard !== firstCall);
      yield* d.drop(missing);
    }
    d.note("restocked the trap food");
    yield* d.waitUntilTime(42.0);
    yield* d.startWalking(TWO_EAST_OF_TRAP);
    if (lastUnblockedWest) {
      // the multi uses the trap's last charge, so finish the repair after it to have one for the last runner
      yield* d.waitUntil(() => d.game.runners.some((runner) => runner.dying));
      yield* d.repair();
      d.note("repaired the trap");
    }
    yield* d.waitUntil(() => strandedRunners(d, LEFTOVERS_FROM) || d.game.runnersLeft === 0, Infinity);
    if (d.game.runnersLeft > 0) {
      d.note("fed leftover runners");
      yield* killLeftoverRunners(d);
    }
  },
});

/** Pick up the food next to trap from a tile away, during an emote. */
function* pickUpFood(d: DefenderApi, food: Food): ScriptSteps {
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote("zombie-hand");
  yield* d.take(PICKUP_FOOD_TILE, food);
  d.note("picked up the food");
}

// stand on a decoy while runners wait, then pick it up before restocking trap food
const DECOY = tile(EAST_TRAP.x, EAST_TRAP.y + 4);

/**
 * Stand on trap food until 27.0, then on a decoy until 32.4. Restock with any first call food you have left. If last
 * runner is w, drop nw of trap first.
 * Returns whether it went w, and how much second call food is still needed.
 */
function* standOnTrapFood(d: DefenderApi): ScriptSteps<{ lastWentWest: boolean; firstCall: Food; missing: number }> {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropOnArrival(1);
  yield* d.waitUntilTime(27.0);
  const decoy = yield* d.hearCall();
  yield* d.startWalking(DECOY);
  yield* d.dropOnArrival(1);
  yield* d.waitUntilTime(32.4);
  yield* d.take(DECOY, decoy);
  const lastWentWest = (yield* d.firstMovementOf(d.game.runnersTotal)) === "west";
  const firstCall = yield* d.hearCall();
  if (lastWentWest) {
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(1);
  }
  const trapFood = lastWentWest ? 3 : 4;
  const held = Math.min(trapFood, d.me.count(firstCall));
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropOnArrival(held);
  return { lastWentWest, firstCall, missing: trapFood - held };
}
