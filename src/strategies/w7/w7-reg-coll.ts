import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { dodgeRpHealers } from "ba-sim/utils/calls";
import {
  eggsToEastCannon,
  loadRedsSavingOne,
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
const LEAVE_BY = 33.0;
// up the west side of the west cannon to the converter, out of the healers' sight
const WEST_OF_WEST_CANNON = tile(17, 36);
const WEST_SIDE_NORTH = tile(18, 28);
// the collector shoots reds at the healers from then
const SHOOT_FROM = 59.4;
const GOAL_END_TIME = 75.0;
const GOAL_END = waveTick(GOAL_END_TIME);

/**
 * Wave 7 reg. Runs up the west side with the attackers and takes the first call's eggs by the rangers, out of the
 * healers' sight. That's 6 reds, or up to 8 of another color, which it converts to red up the west side of the west
 * cannon. With reds, it runs around the healers' sight to the cannon instead. Loads the east hopper and shoots reds at
 * the healers, reloading reds left over once the hopper runs empty.
 */
export default collectorScript({
  id: "w7-reg-coll",
  name: "Reg coll",
  role: "collector",
  waves: [7],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    // an rp healer that follows the collector comes along to the cannon, where penance can't reach the hopper's tile
    yield* dodgeRpHealers(c, GOAL_END, toTheHopper(c));
    // spare reds only on the rps, ideally the 48s, until the main's cape keeps the hopper's last egg from running out
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, { until: GOAL_END_TIME });
    yield* c.waitUntilTime(SHOOT_FROM);
    // a red left over goes in once the hopper runs empty, e.g. for the main's second cape in a narnia wave
    yield* shootAndReload(c, EAST_LAUNCHER, EAST_HOPPER);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

// takes eggs on the west side, converts them, and loads the east hopper
function* toTheHopper(c: CollectorApi): ScriptSteps {
  yield* runUpWest(c, WEST_EGG_WAIT);
  const done = () => c.me.bagEggs >= REDS_WANTED && c.time >= LEAVE_BY;
  yield* takeWestEggs(c, { wait: WEST_EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done });
  yield* eggsToEastCannon(c, [WEST_OF_WEST_CANNON, WEST_SIDE_NORTH]);
  yield* loadRedsSavingOne(c, EAST_HOPPER);
}
