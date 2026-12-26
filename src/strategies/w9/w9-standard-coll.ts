import { collectorScript, tile } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { dodgeRpHealers } from "ba-sim/utils/calls";
import {
  redMayHit,
  shootCapesAndStrayRunner,
  shootRpsEarly,
  westEggsToEastHopper,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { EAST_HOPPER, EAST_LAUNCHER } from "ba-sim/tiles";

// the first call's eggs stop dropping at 30.0, and converting takes time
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
    yield* dodgeRpHealers(c, GOAL_END, westEggsToEastHopper(c, { leaveBy: LEAVE_BY, westSide: [WEST_SIDE_NORTH] }));
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, {
      until: CAPE_FROM,
      hold: () => c.time < SIX_SAFE_FROM && redMayHit(c, EAST_LAUNCHER, SIX),
    });
    // the last red goes in once a runner outlives the main's cape
    yield* shootCapesAndStrayRunner(c, { hopper: EAST_HOPPER });
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});
