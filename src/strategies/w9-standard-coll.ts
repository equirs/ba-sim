import { chebyshev, teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  convertToRed,
  dodgeRpHealers,
  hearEgg,
  launcherTarget,
  loadRedsSavingOne,
  shootCapesAndStrayRunner,
  shootRpsEarly,
  takeEggs,
} from "ba-sim/strats";
import { COLLECTOR_CONVERTER, EAST_HOPPER, EAST_LAUNCHER, HIDDEN_RUN, RUN_UP_WEST_START } from "ba-sim/tiles";

// where the run-up turns for the ranger spawn (W8 recording)
const RUN_UP_TURN = tile(25, 26);
// beside the ranger spawn, far west and out of the healers' sight
const EGG_WAIT = tile(19, 45);
// the eggs west of this stay out of the healers' sight
const EAST_EDGE = 23;
// 6 reds or more (user), but 7-8 of another color convert to more reds
const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
// with 6, the collector leaves then, since the first call's eggs stop dropping at 30.0 and there's time to convert
const LEAVE_BY = 27.6;
// up the west side to the converter, out of the healers' sight
const WEST_SIDE_NORTH = tile(18, 29);
const AT_CONVERTER = tile(COLLECTOR_CONVERTER.x, COLLECTOR_CONVERTER.y + 1);
// north of the cannon, from where the way down to the hopper stays out of the healer spawn's sight
const EAST_CANNON_APPROACH = tile(37, 29);
// a red landing after the 60.0 spawn check can't bring the 66s out early
const SIX_SAFE_FROM = 59.4;
const SIX = 1;
// a red's splash reach, with a tile a tick for the healers' steps during its flight
const SPLASH_REACH = 3 + 2;
// the main's cape, 4.8s after the 66s's spawn, stalls from then and keeps the hopper's reds from running out
const CAPE_FROM = 70.8;
const GOAL_END = Math.round(87.0 / 0.6);

/**
 * Wave 9 Standard. Runs up the west side with the attackers and takes the first call's eggs by the rangers, out of the
 * healers' sight: 6 reds, or up to 8 of another color, which it converts to red up the west side. Loads the east hopper,
 * shoots spare reds at the 30s, 36s and 48s before the main's cape, then shoots reds at the healers during it (user).
 */
export default teammateScript({
  id: "w9-standard-coll",
  name: "W9 Standard coll",
  role: "collector",
  waves: [9],
  *run(c) {
    c.keepCalling();
    // the collector doesn't keep rps lured (user), and brings one that follows it to the cannon
    yield* dodgeRpHealers(c, GOAL_END, toTheHopper(c));
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, { until: CAPE_FROM, hold: () => mayHitSix(c) });
    // the last red goes in once a runner outlives the main's cape (user)
    yield* shootCapesAndStrayRunner(c, { hopper: EAST_HOPPER });
  },
});

/**
 * Returns whether a red now could hit or splash the 6s before the 60.0 check, which would kill it early and bring the 66s
 * out on 60.0.
 */
function mayHitSix(c: PlayerApi): boolean {
  const target = launcherTarget(c, EAST_LAUNCHER);
  const six = c.game.healers.find(({ id, dying }) => id === SIX && !dying);
  if (c.time >= SIX_SAFE_FROM || target === undefined || six === undefined) {
    return false;
  }
  return chebyshev(target.position, six.position) <= SPLASH_REACH;
}

// takes eggs on the west side, converts them, and loads the east hopper
function* toTheHopper(c: PlayerApi): ScriptSteps {
  yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
  yield* c.waitUntilOn(RUN_UP_TURN);
  yield* c.send(c.clicks.walk(EGG_WAIT));
  const wanted = (yield* hearEgg(c)) === "red-egg" ? REDS_WANTED : OTHERS_WANTED;
  const enough = () => c.me.bagEggs >= REDS_WANTED && c.time >= LEAVE_BY;
  yield* takeEggs(c, wanted, enough, (spot) => spot.x <= EAST_EDGE);
  yield* c.send(c.clicks.emptyBag());
  if (c.me.count("blue-egg") + c.me.count("green-egg") === 0) {
    yield* c.walkTo(HIDDEN_RUN);
    yield* c.walkTo(EAST_CANNON_APPROACH);
  } else {
    yield* c.walkTo(WEST_SIDE_NORTH);
    yield* c.walkTo(AT_CONVERTER);
    yield* convertToRed(c);
  }
  yield* loadRedsSavingOne(c, EAST_HOPPER);
}
