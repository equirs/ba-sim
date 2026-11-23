import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import { convertToRed, dodgeRpHealers, loadReds, shootHealers, takeEggs } from "ba-sim/strats";
import { COLLECTOR_CONVERTER, EAST_HOPPER, EAST_LAUNCHER, HIDDEN_RUN, RUN_UP_WEST_START } from "ba-sim/tiles";

// with the attackers, out of the healers' sight (recording)
const EGG_WAIT = tile(19, 45);
// the eggs west of this stay out of the healers' sight
const EAST_EDGE = 25;
// the collector leaves to convert once it holds this many (user)
const EGGS_WANTED = 6;
// up the west side to the converter, out of the healers' sight (recording)
const WEST_SIDE_NORTH = tile(18, 28);
const AT_CONVERTER = tile(COLLECTOR_CONVERTER.x, COLLECTOR_CONVERTER.y + 1);
// north of the cannon, from where the way down to the hopper stays out of the healer spawn's sight
const EAST_CANNON_APPROACH = tile(37, 29);
// the collector shoots reds at the healers from then (recording)
const SHOOT_FROM = 59.4;
const GOAL_END = Math.round(75.0 / 0.6);

/**
 * Wave 7 reg. Runs up the west side with the attackers and takes 6 of the first call's eggs out of the healers' sight,
 * then converts them to red, or runs around the healers' sight to the cannon if they're red. Loads the east hopper and
 * shoots reds at the healers.
 */
export default teammateScript({
  id: "w7-reg-coll",
  name: "W7 reg coll",
  role: "collector",
  waves: [7],
  *run(c) {
    c.keepCalling();
    // an rp healer that follows the collector comes along to the cannon, where penance can't reach the hopper's tile
    yield* dodgeRpHealers(c, GOAL_END, toTheHopper(c));
    yield* c.waitUntilTime(SHOOT_FROM);
    yield* shootHealers(c, EAST_LAUNCHER);
  },
});

// takes eggs on the west side, converts them, and loads the east hopper
function* toTheHopper(c: PlayerApi): ScriptSteps {
  yield* c.walkTo(RUN_UP_WEST_START);
  yield* c.send(c.clicks.walk(EGG_WAIT));
  yield* takeEggs(
    c,
    EGGS_WANTED,
    () => false,
    (spot) => spot.x <= EAST_EDGE,
  );
  yield* c.send(c.clicks.emptyBag());
  if (c.me.count("blue-egg") + c.me.count("green-egg") === 0) {
    yield* c.walkTo(HIDDEN_RUN);
    yield* c.walkTo(EAST_CANNON_APPROACH);
  } else {
    yield* c.walkTo(WEST_SIDE_NORTH);
    yield* c.walkTo(AT_CONVERTER);
    yield* convertToRed(c);
  }
  yield* loadReds(c, EAST_HOPPER);
}
