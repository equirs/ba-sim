import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { dodgeRpHealers } from "ba-sim/utils/calls";
import {
  eggsToEastCannon,
  loadRedsSavingOne,
  redMayHit,
  shootAndReload,
  shootRpsEarly,
  takeWestEggs,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT } from "ba-sim/tiles";

// 6 reds are enough, but 7-8 of another color convert to more reds
const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
// with 6, the collector leaves then, since the first call's eggs stop dropping at 30.0 and there's time to convert
const LEAVE_BY = 27.6;
// up the west side to the converter, out of the healers' sight
const WEST_SIDE_NORTH = tile(18, 29);
// a red landing after the 54.0 spawn check can't bring the 60s out early
const SIX_SAFE_FROM = 53.4;
const SIX = 1;
// the main's cape stalls from 60.6, which keeps the hopper's reds from running out
const SHOOT_FROM = 61.2;
const GOAL_END = waveTick(75.0);

/**
 * Wave 8 No X. Runs up the west side with the attackers and takes the first call's eggs by the rangers, out of the
 * healers' sight. That's 6 reds, or up to 8 of another color, which it converts to red up the west side. Loads the east
 * hopper, shoots spare reds at the 30s and 36s, then shoots reds at the healers, the 60s once it comes in range.
 */
export default collectorScript({
  id: "w8-no-x-coll",
  name: "No X coll",
  role: "collector",
  waves: [8],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    // the collector doesn't lure healers, and brings an rp that follows it to the cannon
    yield* dodgeRpHealers(c, GOAL_END, toTheHopper(c));
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, {
      until: SHOOT_FROM,
      hold: () => c.time < SIX_SAFE_FROM && redMayHit(c, EAST_LAUNCHER, SIX),
    });
    yield* c.waitUntilTime(SHOOT_FROM);
    yield* shootAndReload(c, EAST_LAUNCHER, EAST_HOPPER);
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
