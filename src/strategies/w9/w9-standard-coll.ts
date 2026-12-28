import { collectorScript } from "ba-sim";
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
import { EAST_HOPPER, EAST_LAUNCHER, WEST_SIDE } from "ba-sim/tiles";
import { expectFood } from "ba-sim/utils/penance";
import { W9_STANDARD_FOODS } from "ba-sim/presets";

// first call eggs stop dropping at 30.0, and converting takes time
const LEAVE_BY = 27.6;
// reds landing after the 60.0 check can't bring the 66s out early
const SIX_SAFE_FROM = 59.4;
const SIX = 1;
// main capes 4.8s after the 66s spawns, hopper won't run out from here
const CAPE_FROM = 70.8;
const GOAL_END = waveTick(87.0);

/**
 * Run up with attackers, grab 6 reds, or up to 8 of another color and convert down the west side. Load east hopper.
 * Shoot spare reds at the 30s, 36s and 48s before main's cape, then at healers during it.
 */
export default collectorScript({
  id: "w9-standard-coll",
  name: "Standard coll",
  role: "collector",
  waves: [9],
  formats: ["DuoAtt"],
  *run(c) {
    expectFood(c, W9_STANDARD_FOODS);
    c.keepCalling();
    // don't hold on to rps, bring any that's on you to the cannon
    yield* dodgeRpHealers(c, GOAL_END, westEggsToEastHopper(c, { leaveBy: LEAVE_BY, westSide: [WEST_SIDE] }));
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, {
      until: CAPE_FROM,
      hold: () => c.time < SIX_SAFE_FROM && redMayHit(c, EAST_LAUNCHER, SIX),
    });
    // load the last red if a runner outlives main's cape
    yield* shootCapesAndStrayRunner(c, { hopper: EAST_HOPPER });
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});
