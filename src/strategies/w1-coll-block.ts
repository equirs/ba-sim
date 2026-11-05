import { defenderScript } from "ba-sim";
import { EAST_OF_TRAP, EAST_TRAP, SHIR_MAINSTACK } from "ba-sim/tiles";

const TRAP_FOOD = 2;
const MAINSTACK_FOOD = 2;

/**
 * The defender's half of the usual wave 1: trap food, a bad food on the way to the Shir mainstack to pull runners, then
 * back onto the trap until the multikill at 24.0. The collector blocks the spawn, so no reaction is needed.
 */
export default defenderScript({
  id: "w1-coll-block",
  name: "Coll block",
  role: "defender",
  waves: [1],
  *run(d) {
    yield* d.send(d.clicks.stock());
    yield* d.waitUntilTime(1.8);
    yield* d.send(d.clicks.walk(EAST_TRAP));
    yield* d.waitUntilTime(7.8);
    yield* d.send(...d.clicks.drop(d.call, TRAP_FOOD));
    yield* d.waitUntilTime(8.4);
    yield* d.send(d.clicks.walk(SHIR_MAINSTACK));
    yield* d.waitUntilTime(10.2);
    yield* d.send(...d.clicks.drop(d.badFood));
    yield* d.waitUntilTime(11.4);
    yield* d.send(...d.clicks.drop(d.call, MAINSTACK_FOOD));
    yield* d.waitUntilTime(12.0);
    yield* d.send(d.clicks.walk(EAST_TRAP));
    yield* d.waitUntilTime(24.0);
    yield* d.send(d.clicks.walk(EAST_OF_TRAP));
  },
});
