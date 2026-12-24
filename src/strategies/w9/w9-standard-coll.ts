import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { dodgeRpHealers } from "ba-sim/utils/calls";
import {
  eggsToEastCannon,
  loadRedsSavingOne,
  redMayHit,
  shootCapesAndStrayRunner,
  shootRpsEarly,
  takeWestEggs,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT } from "ba-sim/tiles";

// 6 reds or more, but 7-8 of another color convert to more reds
const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
// with 6, the collector leaves then, since the first call's eggs stop dropping at 30.0 and there's time to convert
const LEAVE_BY = 27.6;
// up the west side to the converter, out of the healers' sight
const WEST_SIDE_NORTH = tile(18, 29);
// a red landing after the 60.0 spawn check can't bring the 66s out early
const SIX_SAFE_FROM = 59.4;
const SIX = 1;
// the main's cape, 4.8s after the 66s's spawn, stalls from then and keeps the hopper's reds from running out
const CAPE_FROM = 70.8;
const GOAL_END = waveTick(87.0);

/**
 * Wave 9 Standard. Runs up the west side with the attackers and takes the first call's eggs by the rangers, out of the
 * healers' sight. That's 6 reds, or up to 8 of another color, which it converts to red up the west side. Loads the east
 * hopper, shoots spare reds at the 30s, 36s and 48s before the main's cape, then shoots reds at the healers during it.
 */
export default collectorScript({
  id: "w9-standard-coll",
  name: "Standard coll",
  role: "collector",
  waves: [9],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    // the collector doesn't keep rps lured, and brings one that follows it to the cannon
    yield* dodgeRpHealers(c, GOAL_END, toTheHopper(c));
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, {
      until: CAPE_FROM,
      hold: () => c.time < SIX_SAFE_FROM && redMayHit(c, EAST_LAUNCHER, SIX),
    });
    // the last red goes in once a runner outlives the main's cape
    yield* shootCapesAndStrayRunner(c, { hopper: EAST_HOPPER });
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

// takes eggs on the west side, converts them, and loads the east hopper
function* toTheHopper(c: CollectorApi): ScriptSteps {
  yield* runUpWest(c, WEST_EGG_WAIT);
  const done = () => c.me.bagEggs >= REDS_WANTED && c.time >= LEAVE_BY;
  yield* takeWestEggs(c, { wait: WEST_EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done });
  yield* eggsToEastCannon(c, [WEST_SIDE_NORTH]);
  yield* loadRedsSavingOne(c, EAST_HOPPER);
}
