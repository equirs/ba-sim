import { collectorScript, tile } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { dodgeRpHealers } from "ba-sim/utils/calls";
import {
  shootAndReload,
  shootRpsEarly,
  westEggsToEastHopper,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { EAST_HOPPER, EAST_LAUNCHER } from "ba-sim/tiles";

// first call eggs stop dropping at 30.0, and converting takes time
const LEAVE_BY = 33.0;
// west side of the west cannon, gets to the converter out of healer los
const WEST_OF_WEST_CANNON = tile(17, 36);
const WEST_SIDE_NORTH = tile(18, 28);
// shoot reds at healers from here
const SHOOT_FROM = 59.4;
const GOAL_END_TIME = 75.0;
const GOAL_END = waveTick(GOAL_END_TIME);

/**
 * Run up with attackers, grab 6 reds, or up to 8 of another color and convert. Load east hopper, shoot reds at healers,
 * reload any leftovers once it's empty.
 * Stay out of healer los on the way back.
 */
export default collectorScript({
  id: "w7-reg-coll",
  name: "Reg coll",
  role: "collector",
  waves: [7],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    // bring any rp healer on you to the cannon, penance can't reach the hopper tile
    yield* dodgeRpHealers(
      c,
      GOAL_END,
      westEggsToEastHopper(c, { leaveBy: LEAVE_BY, westSide: [WEST_OF_WEST_CANNON, WEST_SIDE_NORTH] }),
    );
    // only shoot spare reds at rps (ideally the 48s) until the main's cape
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, { until: GOAL_END_TIME });
    yield* c.waitUntilTime(SHOOT_FROM);
    // reload leftover reds once the hopper is empty, e.g. for main's second cape if there's a narnia
    yield* shootAndReload(c, EAST_LAUNCHER, EAST_HOPPER);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});
