import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { distractCrashedRunners, shootHealers, stackHardCrashes, wentWestTwice } from "ba-sim/strats";
import { EAST_LAUNCHER, EAST_LOGS, NORTH_OF_TRAP, WEST_OF_HAMMER } from "ba-sim/tiles";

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
// The relure steps east of the trap, by time from the 48s's spawn, then the walk that brings the 42s into the cubby at
// (42,31) and the 48s to (43,33), while the defender stands on (40,33) where penance can't reach (user)
const RELURE_EAST = tile(47, 34);
const RELURE_WEST = tile(46, 34);
const RELURE_STEPS = [
  { after: -0.6, to: RELURE_WEST },
  { after: 0, to: RELURE_EAST },
  { after: 1.2, to: RELURE_WEST },
  { after: 2.4, to: RELURE_EAST },
  { after: 6.0, to: tile(45, 32) },
  { after: 6.6, to: tile(45, 27) },
  { after: 7.8, to: tile(40, 33) },
];
const FORTY_EIGHT = 6;
const FORTY_EIGHT_SPAWN = 48.0;
// a 48s held back a check by a late death, which the relure waits for so it also ends on the east side (user)
const LATE_FORTY_EIGHT_SPAWN = 54.0;
const TICK = 0.6;
const FIRE_FROM = 61.2;
// After runners crash on the trap food the defender multis from 48.0, with the triangle's first three foods, and only
// relures the 48s east (user's recording, seed 366)
const LATE_LEAVE_TRAP = 48.0;
const LATE_RELURE_STEPS = [
  { at: 52.8, to: RELURE_WEST },
  { at: 58.2, to: tile(40, 33) },
];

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
    yield* dropMainstack(d);
    yield* d.waitUntilTime(TO_LOGS);
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(NORTH_OF_CANNON);
    yield* d.waitUntilTime(BACK_TO_TRAP);
    // with a reserve runner, the multikill needs a runner dead first, which standing on the trap food holds off (user)
    let crashes = false;
    yield* d.waitUntil(() => d.game.runnersKilled > 0 || (crashes = stackHardCrashes(d)), Infinity);
    if (crashes && (yield* distractCrashedRunners(d))) {
      yield* lateMulti(d);
      return;
    }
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

// Drops the mainstack, or with a first runner that went west twice one food short of it, and the last west of the hammer
// spawn, which draws the runner back to the mainstack (as in the W5 and W6 defenders)
function* dropMainstack(d: DefenderApi): ScriptSteps {
  if (!wentWestTwice(d, 1)) {
    yield* d.dropOnArrival(MAINSTACK_FOOD, OFF_MAINSTACK);
    return;
  }
  yield* d.dropOnArrival(MAINSTACK_FOOD - 1, WEST_OF_HAMMER);
  yield* d.dropOnArrival(1);
  d.note("recovered a ww first runner");
}

// drops a single good food on each of the triangle's tiles, then heads east of the trap to relure
function* triangle(d: DefenderApi, tiles = TRIANGLE): ScriptSteps {
  yield* d.startWalking(tiles[0]!);
  for (const next of [...tiles.slice(1), RELURE_EAST]) {
    yield* d.dropOnArrival(1, next);
  }
}

// the late multi after runners crashed on the trap food, then the shots from the east cannon
function* lateMulti(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(LATE_LEAVE_TRAP);
  yield* triangle(d, TRIANGLE.slice(0, 3));
  for (const { at, to } of LATE_RELURE_STEPS) {
    yield* d.waitUntilTime(at);
    yield* d.startWalking(to);
  }
  yield* d.waitUntilTime(FIRE_FROM);
  yield* shootHealers(d, EAST_LAUNCHER);
}

function* relure(d: DefenderApi): ScriptSteps {
  const fortyEight = () => d.game.healers.find(({ id }) => id === FORTY_EIGHT);
  const [early, ...rest] = RELURE_STEPS;
  yield* d.waitUntilTime(FORTY_EIGHT_SPAWN + early!.after);
  yield* d.startWalking(early!.to);
  yield* d.waitUntil(() => fortyEight() !== undefined || d.time >= LATE_FORTY_EIGHT_SPAWN + TICK / 2, Infinity);
  const spawned = fortyEight()?.spawnedOn;
  const from = spawned === undefined ? FORTY_EIGHT_SPAWN : spawned * TICK;
  for (const { after, to } of rest) {
    yield* d.waitUntilTime(from + after);
    yield* d.startWalking(to);
  }
}
