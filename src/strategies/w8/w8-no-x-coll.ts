import { collectorScript } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { dodgeRpHealers } from "ba-sim/utils/calls";
import {
  redMayHit,
  shootAndReload,
  shootRpsEarly,
  westEggsToEastHopper,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { EAST_HOPPER, EAST_LAUNCHER, WEST_SIDE } from "ba-sim/tiles";

// first call eggs stop dropping at 30.0, and converting takes time
const LEAVE_BY = 27.6;
// reds landing after the 54.0 check can't bring the 60s out early
const SIX_SAFE_FROM = 53.4;
const SIX = 1;
// main capes at 60.6, hopper won't run out from here
const SHOOT_FROM = 61.2;
const GOAL_END = waveTick(75.0);

/**
 * Run up with attackers, grab 6 reds, or up to 8 of another color and convert down the west side. Load east hopper.
 * Shoot spare reds at the 30s and 36s, then at healers, 60s once it's in range.
 */
export default collectorScript({
  id: "w8-no-x-coll",
  name: "No X coll",
  role: "collector",
  waves: [8],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    // don't lure healers. bring any rp that's on you to the cannon
    yield* dodgeRpHealers(c, GOAL_END, westEggsToEastHopper(c, { leaveBy: LEAVE_BY, westSide: [WEST_SIDE] }));
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, {
      until: SHOOT_FROM,
      hold: () => c.time < SIX_SAFE_FROM && redMayHit(c, EAST_LAUNCHER, SIX),
    });
    yield* c.waitUntilTime(SHOOT_FROM);
    yield* shootAndReload(c, EAST_LAUNCHER, EAST_HOPPER);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});
