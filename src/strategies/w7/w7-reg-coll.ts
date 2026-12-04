import { teammateScript, tile, waveTick, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  dodgeRpHealers,
  eggsToEastCannon,
  loadRedsSavingOne,
  shootAndReload,
  shootRpsEarly,
  takeWestEggs,
} from "ba-sim/strats";
import { EAST_HOPPER, EAST_LAUNCHER, RUN_UP_WEST_START } from "ba-sim/tiles";

// where the run-up turns for the ranger spawn (user)
const RUN_UP_TURN = tile(25, 26);
// beside the ranger spawn, far west and out of the healers' sight (user)
const EGG_WAIT = tile(18, 46);
// 6 reds are enough, but 7-8 of another color convert to more reds (user)
const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
// with 6, the collector leaves then, since the first call's eggs stop dropping at 30.0 and there's time to convert
const LEAVE_BY = 33.0;
// up the west side of the west cannon to the converter, out of the healers' sight (user)
const WEST_OF_WEST_CANNON = tile(17, 36);
const WEST_SIDE_NORTH = tile(18, 28);
// the collector shoots reds at the healers from then (recording)
const SHOOT_FROM = 59.4;
const GOAL_END = waveTick(75.0);

/**
 * Wave 7 reg. Runs up the west side with the attackers and takes the first call's eggs by the rangers, out of the
 * healers' sight: 6 reds, or up to 8 of another color, which it converts to red up the west side of the west cannon.
 * With reds, it runs around the healers' sight to the cannon instead. Loads the east hopper and
 * shoots reds at the healers, reloading reds left over once the hopper runs empty.
 */
export default teammateScript({
  id: "w7-reg-coll",
  name: "W7 Reg coll",
  role: "collector",
  waves: [7],
  *run(c) {
    c.keepCalling();
    // an rp healer that follows the collector comes along to the cannon, where penance can't reach the hopper's tile
    yield* dodgeRpHealers(c, GOAL_END, toTheHopper(c));
    // reds on the rps, ideally the 48s, before the main's cape, which keeps the hopper's last egg from running out (user)
    yield* shootRpsEarly(c, EAST_LAUNCHER, GOAL_END, { until: SHOOT_FROM });
    yield* c.waitUntilTime(SHOOT_FROM);
    // a red left over goes in once the hopper runs empty, e.g. for the main's second cape in a narnia wave (user)
    yield* shootAndReload(c, EAST_LAUNCHER, EAST_HOPPER);
  },
});

// takes eggs on the west side, converts them, and loads the east hopper
function* toTheHopper(c: PlayerApi): ScriptSteps {
  yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
  yield* c.waitUntilOn(RUN_UP_TURN);
  const done = () => c.me.bagEggs >= REDS_WANTED && c.time >= LEAVE_BY;
  yield* takeWestEggs(c, { wait: EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done });
  yield* eggsToEastCannon(c, [WEST_OF_WEST_CANNON, WEST_SIDE_NORTH]);
  yield* loadRedsSavingOne(c, EAST_HOPPER);
}
