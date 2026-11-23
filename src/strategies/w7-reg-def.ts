import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { shootHealers } from "ba-sim/strats";
import { EAST_LAUNCHER, EAST_LOGS, NORTH_OF_TRAP } from "ba-sim/tiles";

// from the user's recording
const TOWARD_DISPENSER = tile(33, 16);
const SAFETY_FOOD = tile(43, 29);
const TO_TRAP = 12.0;
const TOWARD_MAINSTACK = tile(35, 43);
const TRAIL_BAD_FOOD = tile(39, 39);
const MAINSTACK = tile(36, 42);
const MAINSTACK_FOOD = 5;
const OFF_MAINSTACK = tile(39, 43);
const TO_LOGS = 19.8;
const NORTH_OF_CANNON = tile(38, 36);
const BACK_TO_TRAP = 26.4;
const REPAIR = 31.2;
const RESTOCK = 34.2;
const RESTOCK_FOOD = 3;
// the triangle starts on moving off the trap at either time (user)
const LEAVE_TRAP_TIMES = [36.0, 42.0];
// the Hendi triangle's single good foods, which slow the runners into an automatic multikill (user: all four)
const TRIANGLE = [tile(41, 39), tile(44, 41), tile(46, 38), tile(42, 38)];
// the relure steps east of the trap, then the walk that brings the 42s into the cubby at (42,31) and the 48s to (43,33)
const RELURE_EAST = tile(47, 34);
const RELURE_WEST = tile(46, 34);
const RELURE_STEPS = [
  { at: 47.4, to: RELURE_WEST },
  { at: 48.0, to: RELURE_EAST },
  { at: 49.2, to: RELURE_WEST },
  { at: 50.4, to: RELURE_EAST },
  { at: 54.0, to: tile(45, 32) },
  { at: 54.6, to: tile(45, 27) },
  { at: 55.8, to: tile(40, 33) },
];
const FIRE_FROM = 61.2;

/**
 * Wave 7 reg. Stocks after calling, drops safety food north of the trap, trap food, bad food on the trail and a
 * mainstack, takes logs and repairs once the first call ends. Then restocks the trap and leaves it at 36.0 for the Hendi
 * triangle, relures the 42s and 48s east of the trap, and shoots reds from the east cannon.
 */
export default defenderScript({
  id: "w7-reg-def",
  name: "W7 reg def",
  role: "defender",
  waves: [7],
  *run(d) {
    d.keepCalling();
    // the quick start's first tick has no call to make, so the defender steps toward the dispenser first (recording)
    yield* d.send(d.clicks.walk(TOWARD_DISPENSER));
    yield* d.stock();
    yield* d.walkTo(SAFETY_FOOD);
    yield* d.hearCall();
    yield* d.drop(1, d.badFood);
    yield* d.waitUntilTime(TO_TRAP);
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropOnArrival(4, TOWARD_MAINSTACK);
    yield* d.waitUntilOn(TRAIL_BAD_FOOD);
    yield* d.dropAndWalk(1, MAINSTACK, d.badFood);
    yield* d.dropOnArrival(MAINSTACK_FOOD, OFF_MAINSTACK);
    yield* d.waitUntilTime(TO_LOGS);
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(NORTH_OF_CANNON);
    yield* d.waitUntilTime(BACK_TO_TRAP);
    // with a reserve runner, the multikill needs a runner dead first, which standing on the trap food holds off (user)
    yield* d.waitUntil(() => d.game.runnersKilled > 0, Infinity);
    yield* d.walkTo(NORTH_OF_TRAP);
    yield* d.waitUntilTime(REPAIR);
    if (d.game.traps.east.needsRepair) {
      yield* d.repair("east");
    }
    yield* d.waitUntilTime(RESTOCK);
    yield* d.drop(RESTOCK_FOOD, undefined, RESTOCK_FOOD);
    yield* d.waitUntilTime(LEAVE_TRAP_TIMES.find((time) => time >= d.time) ?? d.time);
    yield* triangle(d);
    yield* relure(d);
    yield* d.waitUntilTime(FIRE_FROM);
    yield* shootHealers(d, EAST_LAUNCHER);
  },
});

function* triangle(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(TRIANGLE[0]!);
  for (const next of [...TRIANGLE.slice(1), RELURE_EAST]) {
    yield* d.dropOnArrival(1, next);
  }
}

function* relure(d: DefenderApi): ScriptSteps {
  for (const { at, to } of RELURE_STEPS) {
    yield* d.waitUntilTime(at);
    yield* d.startWalking(to);
  }
}
