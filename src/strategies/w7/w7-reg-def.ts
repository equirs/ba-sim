import { defenderScript, tile, type DefenderApi, type HealerView, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, stopWhen, TICK } from "ba-sim/utils/basics";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import {
  distractCrashedRunners,
  eastStart,
  killLeftoverRunners,
  relureEastOfCannon,
  stackHardCrashes,
  strandedRunners,
  type EastRelure,
  hendiTriangle,
} from "ba-sim/utils/defender";
import { livingHealer, playerSearchOn, wentWestTwice } from "ba-sim/utils/penance";
import { follows } from "ba-sim/presets";
import {
  DELAY_POST_MAINSTACK,
  EAST_CANNON,
  EAST_LAUNCHER,
  EAST_LOGS,
  HENKE_MAINSTACK,
  NORTH_OF_CANNON,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
  TRAIL,
  WEST_OF_HAMMER,
} from "ba-sim/tiles";
const TO_LOGS = 19.8;
const BACK_TO_TRAP = 26.4;
const REPAIR = 31.2;
const RESTOCK = 34.2;
const RESTOCK_FOOD = 3;
// triangle starts as you step off trap food at one of these times
const LEAVE_TRAP_TIMES = [36.0, 42.0];
// east of trap. healers on you wait on (47,39), stepping 1w lets them walk down
const RELURE_WAIT = tile(47, 34);
const FIRE_FROM = 61.2;

/**
 * Stock after calling. Drop safety food, trap food, bad trail and ms, then logs, repair after the first call.
 * Restock trap, leave at 36.0 for the Hendi triangle, relure the 42s and 48s east of trap, shoot reds.
 */
export default defenderScript({
  id: "w7-reg-def",
  name: "Reg def",
  role: "defender",
  waves: [7],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* eastStart(d);
    yield* d.dropOnArrival(4, SHIR_MAINSTACK);
    yield* d.waitUntilOn(TRAIL);
    yield* d.dropAndWalk(1, HENKE_MAINSTACK, d.badFood);
    yield* dropMainstack(d);
    yield* d.waitUntilTime(TO_LOGS);
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(NORTH_OF_CANNON);
    yield* d.waitUntilTime(BACK_TO_TRAP);
    // if there's a reserve left, the multi needs a dead runner first, and standing on trap food prevents that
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
    yield* d.drop(RESTOCK_FOOD);
    yield* d.waitUntilTime(LEAVE_TRAP_TIMES.find((time) => time >= d.time) ?? d.time);
    yield* hendiTriangle(d, RELURE_WAIT);
    yield* relure(d);
    yield* finishWave(d);
  },
});

const MAINSTACK_FOOD = 5;

// Drop ms. If first runner is w w, drop the last food west of the hammer spawn instead to bring it back to ms.
function* dropMainstack(d: DefenderApi): ScriptSteps {
  if (!wentWestTwice(d, 1)) {
    yield* d.dropOnArrival(MAINSTACK_FOOD, DELAY_POST_MAINSTACK);
    return;
  }
  yield* d.dropOnArrival(MAINSTACK_FOOD - 1, WEST_OF_HAMMER);
  yield* d.dropOnArrival(1);
  d.note("recovered a ww first runner");
}

// if runners crashed on trap food, multi from 48.0 with the triangle's first 3 foods
const LATE_LEAVE_TRAP = 48.0;

// late multi after a crash, then shoot reds
function* lateMulti(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(LATE_LEAVE_TRAP);
  yield* hendiTriangle(d, RELURE_WAIT, 3);
  yield* relure(d);
  yield* finishWave(d);
}

// multi is over by now (runners die by 73.8)
const LEFTOVERS_FROM = 75.0;

// shoot reds, but go feed any runners the multi missed
function* finishWave(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(FIRE_FROM);
  if (yield* stopWhen(() => strandedRunners(d, LEFTOVERS_FROM), shootReds(d))) {
    d.note("fed leftover runners");
    yield* killLeftoverRunners(d);
    yield* shootReds(d);
  }
}

function* shootReds(d: DefenderApi): ScriptSteps {
  yield* shootHealers(d, EAST_LAUNCHER);
  yield* shootLeftovers(d, EAST_SIDE_CANNON);
}

// Bring the 48s east of the cannon for reds. 42s too, if healer didn't alch or it was a bad spread. Don't let the 60s
// see you.
const RELURE: Omit<EastRelure, "important"> = { pullFrom: 55.2 };
const EARLIEST_PULL = 54.0;

/**
 * Let the 42s walk down beside you while the 48s is still far. Then pull them south into the cubby (42,31) so the 48s
 * comes from the north onto (43,33), separate from the 42s.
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
  yield* d.startWalking(EAST_CANNON);
}

const PEN = tile(47, 39);
const FORTY_EIGHT = 6;

/**
 * Whether the 48s would join the healers beside you if they wait. It's either about to relure, or following you on a
 * path that misses the pen. Penance step diagonally first, so if it reaches the pen's column above its row, it stops on
 * the pen.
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

// start moving this many ticks before the 48s can pick a target
const RELURE_SOON = 1;

// whether it's on you, or could be within a tick
function aboutToFollow(d: DefenderApi, healer: HealerView): boolean {
  const searchOn = playerSearchOn(d, healer);
  return follows(d, healer) || (searchOn !== null && searchOn - d.game.tick <= RELURE_SOON);
}

const LEAD_REACH = 4;

// healers close behind you other than the 48s, they lead the pull into the cubby (42,31)
function leadsOf(d: DefenderApi): HealerView[] {
  return d.game.healers.filter(
    (healer) =>
      healer.id !== FORTY_EIGHT &&
      !healer.dying &&
      follows(d, healer) &&
      chebyshev(healer.position, d.me.position) <= LEAD_REACH,
  );
}

const GATE_OPEN = tile(46, 34);
// a 48s this close to the pen would walk down with the 42s
const PEN_REACH = 3;
const FORTY_TWO = 5;

// Open the gate while the 42s is on the pen. Close it once the 42s is out, or if a 48s near the pen would follow you
// down too. A 48s that isn't on you stays put.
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
    yield* sameTile(d.me.position, to) || heading ? d.wait() : d.startWalking(to);
  }
}

// Healers following you west step diagonally, so one at least this many tiles further east than north (e.g. on (46,39))
// goes around the cannon's east side. It takes one more step south before turning.
const EAST_SIDE_OFFSET = 7;

// whether the 48s would follow you around the north side of the cannon
function fortyEightNorth(d: DefenderApi): boolean {
  const fortyEight = livingHealer(d, FORTY_EIGHT);
  if (fortyEight === undefined || !follows(d, fortyEight)) {
    return false;
  }
  const { x, y } = fortyEight.position;
  // from the pen it steps west before south
  return sameTile(fortyEight.position, PEN) || x - y < EAST_SIDE_OFFSET;
}
