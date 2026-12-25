import { defenderScript, tile, type DefenderApi, type HealerView, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { distractCrashedRunners, relureEastOfCannon, stackHardCrashes, type EastRelure } from "ba-sim/utils/defender";
import { livingHealer, playerSearchOn, wentWestTwice } from "ba-sim/utils/penance";
import { follows } from "ba-sim/presets";
import { EAST_LAUNCHER, EAST_LOGS, NORTH_OF_TRAP, WEST_OF_HAMMER } from "ba-sim/tiles";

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
// the triangle starts on moving off the trap at either time
const LEAVE_TRAP_TIMES = [36.0, 42.0];
// the Hendi triangle's single good foods, which slow the runners into an automatic multikill (all four)
const TRIANGLE = [tile(41, 39), tile(44, 41), tile(46, 38), tile(42, 38)];
// East of the trap. Healers following the defender here wait on (47,39), and a step west lets them walk down.
const RELURE_WAIT = tile(47, 34);
const GATE_OPEN = tile(46, 34);
const PEN = tile(47, 39);
// a 48s this close to the pen would walk down with the 42s
const PEN_REACH = 3;
// healers this close to the defender lead the pull south, into the cubby (42,31)
const LEAD_REACH = 4;
const FORTY_TWO = 5;
const FORTY_EIGHT = 6;
// The 48s goes east of the cannon for the reds, and the 42s with it, which needs them without the horn alch or after a
// bad spread. The 60s mustn't see the defender.
const RELURE: Omit<EastRelure, "important"> = { pullFrom: 55.2, lastHealer: 7, healersAtOnce: 4 };
const EARLIEST_PULL = 54.0;
// Penance following the defender west step diagonally, so one at least this many tiles further east than north (e.g. on
// (46,39)) rounds the cannon's east side. It takes one more step south before it turns.
const EAST_SIDE_OFFSET = 7;
// how many ticks before a 48s's search for a player the defender starts moving out
const RELURE_SOON = 1;
// where the defender stands for the reds, which penance can't reach, so the 48s sticks on (43,33)
const RED_SPOT = tile(40, 33);
const FIRE_FROM = 61.2;
// After runners crash on the trap food the defender multis from 48.0, with the triangle's first three foods
const LATE_LEAVE_TRAP = 48.0;

/**
 * Wave 7 reg. Stocks after calling, drops safety food north of the trap, trap food, bad food on the trail and a
 * mainstack, takes logs and repairs once the first call ends. Then restocks the trap and leaves it at 36.0 for the Hendi
 * triangle, relures the 42s and 48s east of the trap, and shoots reds from the east cannon.
 */
export default defenderScript({
  id: "w7-reg-def",
  name: "Reg def",
  role: "defender",
  waves: [7],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // an insta's first tick has no call to make, so the defender steps toward the dispenser first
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
    // with a reserve runner, the multikill needs a runner dead first, which standing on the trap food holds off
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
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

// Drops the mainstack. With a first runner that went west twice, the last food goes west of the hammer spawn instead,
// which draws the runner back to the mainstack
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
  for (const next of [...tiles.slice(1), RELURE_WAIT]) {
    yield* d.dropOnArrival(1, next);
  }
}

// the late multi after runners crashed on the trap food, then the shots from the east cannon
function* lateMulti(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(LATE_LEAVE_TRAP);
  yield* triangle(d, TRIANGLE.slice(0, 3));
  yield* relure(d);
  yield* d.waitUntilTime(FIRE_FROM);
  yield* shootHealers(d, EAST_LAUNCHER);
}

/**
 * Lets the 42s walk down beside the defender while the 48s is still far. Then pulls the healers beside it south into
 * the cubby (42,31), so the 48s comes in from the north onto (43,33), apart from the 42s.
 */
function* relure(d: DefenderApi): ScriptSteps {
  const early = () => d.time >= EARLIEST_PULL - TICK / 2 && fortyEightComing(d);
  yield* releaseFortyTwo(d, () => d.time >= RELURE.pullFrom - TICK / 2 || early());
  const leads = leadsOf(d).map(({ id }) => id);
  yield* relureEastOfCannon(d, {
    ...RELURE,
    pullFrom: d.time,
    important: () => leads,
    holdWhile: () => fortyEightNorth(d),
  });
  yield* d.startWalking(RED_SPOT);
}

/**
 * Returns whether the 48s, north of the healers beside the defender, is about to relure or follows the defender on a
 * path that misses the pen, so it would join them if they wait. Penance step across first, so one that reaches the
 * pen's column above its row waits on the pen.
 */
function fortyEightComing(d: DefenderApi): boolean {
  const fortyEight = livingHealer(d, FORTY_EIGHT);
  if (fortyEight === undefined || !aboutToFollow(d, fortyEight)) {
    return false;
  }
  const { x, y } = fortyEight.position;
  if (follows(d, fortyEight) && y - PEN.y >= PEN.x - x) {
    return false;
  }
  return leadsOf(d).every(({ position }) => position.y < fortyEight.position.y);
}

// whether the 48s would follow the defender to the launcher around the cannon's north side
function fortyEightNorth(d: DefenderApi): boolean {
  const fortyEight = livingHealer(d, FORTY_EIGHT);
  if (fortyEight === undefined || !follows(d, fortyEight)) {
    return false;
  }
  const { x, y } = fortyEight.position;
  // from the pen it steps west before south
  return sameTile(fortyEight.position, PEN) || x - y < EAST_SIDE_OFFSET;
}

// whether the healer follows the defender, or searches for a player to follow within a tick
function aboutToFollow(d: DefenderApi, healer: HealerView): boolean {
  const searchOn = playerSearchOn(healer);
  return follows(d, healer) || (searchOn !== null && searchOn - d.game.tick <= RELURE_SOON);
}

// the healers other than the 48s following the defender close by, which lead the pull south into the cubby (42,31)
function leadsOf(d: DefenderApi): HealerView[] {
  return d.game.healers.filter(
    (healer) =>
      healer.id !== FORTY_EIGHT &&
      !healer.dying &&
      follows(d, healer) &&
      chebyshev(healer.position, d.me.position) <= LEAD_REACH,
  );
}

// Opens the gate while the 42s waits on the pen, and closes it once the 42s is out, or while a 48s near the pen would
// follow the defender down with it. A 48s with another target or none stays put.
function* releaseFortyTwo(d: DefenderApi, done: () => boolean): ScriptSteps {
  while (!done()) {
    const living = (id: number) => livingHealer(d, id);
    const fortyTwo = living(FORTY_TWO);
    const fortyEight = living(FORTY_EIGHT);
    const penned = fortyTwo !== undefined && follows(d, fortyTwo) && chebyshev(fortyTwo.position, PEN) <= 1;
    const fortyEightNear =
      fortyEight !== undefined && chebyshev(fortyEight.position, PEN) <= PEN_REACH && aboutToFollow(d, fortyEight);
    const to = penned && !fortyEightNear ? GATE_OPEN : RELURE_WAIT;
    const heading = d.me.destination !== null && sameTile(d.me.destination, to);
    yield* sameTile(d.me.position, to) || heading ? d.wait() : d.send(d.clicks.walk(to));
  }
}
