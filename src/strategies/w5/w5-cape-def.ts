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
// food under the defender while the runners wait, picked up before restocking the trap
const DECOY = tile(EAST_TRAP.x, EAST_TRAP.y + 4);
// with 3, a fourth west runner finds the mainstack empty and eats the bad food next to it
const MAINSTACK_FOOD = 4;
const LAST_RUNNER = 5;
// the multikill is over by then
const LEFTOVERS_FROM = 48.0;

/**
 * The advanced wave 5 strat, which kills every runner by 45.0. A runner has to die by 30.0 for the reserve
 * to spawn then. The defender stocks after calling, sets up on the way to the logs and the Henke mainstack, then
 * holds the trap food for a multikill at 42.0. The main extends the first call to 39.0, and an attacker blocks a last
 * west runner.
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
    const { lastWentWest, firstCall, missing } = yield* holdTrapFood(d);
    // a free movement ends by the cycle start, so a blocked west runner is a tile short by now
    yield* d.waitUntilTime(36.0);
    const lastUnblockedWest =
      lastWentWest && sameTile(d.game.runner(LAST_RUNNER)?.position ?? RUNNER_SPAWN, WEST_MOVEMENT_END);
    if (missing > 0) {
      // the heard call blanks when the call changes
      yield* d.waitUntil(() => d.heard !== firstCall);
      yield* d.drop(missing);
    }
    d.note("restocked the trap food");
    yield* d.waitUntilTime(42.0);
    yield* d.startWalking(TWO_EAST_OF_TRAP);
    if (lastUnblockedWest) {
      // the multikill breaks the trap's last charge, so a repair finishing after it charges the trap for the last runner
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

/** Picks up the food next to the trap again from a tile away, during an emote. */
function* pickUpFood(d: DefenderApi, food: Food): ScriptSteps {
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote();
  yield* d.take(PICKUP_FOOD_TILE, food);
  d.note("picked up the food");
}

/**
 * Stands on trap food until 27.0, then on a decoy until 32.4. Restocks the trap food with the first call's food still
 * held, including the food picked up during the emote and the decoy. A last west runner gets food north-west of the
 * trap first. Returns whether the last runner went west, and how much trap food is missing until the second call.
 */
function* holdTrapFood(d: DefenderApi): ScriptSteps<{ lastWentWest: boolean; firstCall: Food; missing: number }> {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropOnArrival(1);
  yield* d.waitUntilTime(27.0);
  const decoy = yield* d.hearCall();
  yield* d.startWalking(DECOY);
  yield* d.dropOnArrival(1);
  yield* d.waitUntilTime(32.4);
  yield* d.take(DECOY, decoy);
  const lastWentWest = (yield* d.firstMovementOf(LAST_RUNNER)) === "west";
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
