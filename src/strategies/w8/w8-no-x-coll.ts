import { chebyshev, teammateScript, tile, waveTick, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  dodgeRpHealers,
  eggsToEastCannon,
  launcherTarget,
  livingHealer,
  loadRedsSavingOne,
  shootAndReload,
  shootRpsEarly,
  takeWestEggs,
} from "ba-sim/strats";
import { EAST_HOPPER, EAST_LAUNCHER, RUN_UP_WEST_START } from "ba-sim/tiles";

// where the run-up turns for the ranger spawn (recording)
const RUN_UP_TURN = tile(25, 26);
// beside the ranger spawn, far west and out of the healers' sight
const EGG_WAIT = tile(19, 45);
// 6 reds are enough, but 7-8 of another color convert to more reds
const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
// with 6, the collector leaves then, since the first call's eggs stop dropping at 30.0 and there's time to convert
const LEAVE_BY = 27.6;
// up the west side to the converter, out of the healers' sight (recording)
const WEST_SIDE_NORTH = tile(18, 29);
// a red landing after the 54.0 spawn check can't bring the 60s out early
const SIX_SAFE_FROM = 53.4;
const SIX = 1;
// a red's splash reach, with a tile a tick for the healers' steps during its flight
const SPLASH_REACH = 3 + 2;
// the main's cape stalls from 60.6, which keeps the hopper's reds from running out
const SHOOT_FROM = 61.2;
const GOAL_END = waveTick(75.0);

/**
 * Wave 8 No X. Runs up the west side with the attackers and takes the first call's eggs by the rangers, out of the
 * healers' sight: 6 reds, or up to 8 of another color, which it converts to red up the west side. Loads the east hopper,
 * shoots spare reds at the 30s and 36s, then shoots reds at the healers, the 60s once it comes in range (user).
 */
export default teammateScript({
  id: "w8-no-x-coll",
  name: "W8 No X coll",
  role: "collector",
  waves: [8],
  *run(c) {
    c.keepCalling();
    // the collector doesn't lure healers (user), and brings an rp that follows it to the cannon
    yield* dodgeRpHealers(c, GOAL_END, toTheHopper(c));
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, { until: SHOOT_FROM, hold: () => mayHitSix(c) });
    yield* c.waitUntilTime(SHOOT_FROM);
    yield* shootAndReload(c, EAST_LAUNCHER, EAST_HOPPER);
  },
});

/**
 * Returns whether a red now could hit or splash the 6s before the 54.0 check, which would kill it early and bring the 60s
 * out on 54.0 (user).
 */
function mayHitSix(c: PlayerApi): boolean {
  const target = launcherTarget(c, EAST_LAUNCHER);
  const six = livingHealer(c, SIX);
  if (c.time >= SIX_SAFE_FROM || target === undefined || six === undefined) {
    return false;
  }
  return chebyshev(target.position, six.position) <= SPLASH_REACH;
}

// takes eggs on the west side, converts them, and loads the east hopper
function* toTheHopper(c: PlayerApi): ScriptSteps {
  yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
  yield* c.waitUntilOn(RUN_UP_TURN);
  const done = () => c.me.bagEggs >= REDS_WANTED && c.time >= LEAVE_BY;
  yield* takeWestEggs(c, { wait: EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done });
  yield* eggsToEastCannon(c, [WEST_SIDE_NORTH]);
  yield* loadRedsSavingOne(c, EAST_HOPPER);
}
