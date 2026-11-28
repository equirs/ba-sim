import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  clickLandsInStall,
  convertToRed,
  hearEgg,
  loadReds,
  shootAtTheCannon,
  shotsAtHealer,
  takeEggs,
} from "ba-sim/strats";
import { COLLECTOR_CONVERTER, EAST_HOPPER, EAST_LAUNCHER, HIDDEN_RUN } from "ba-sim/tiles";

// the 6s spawn sees the collector here, and follows it south down x=45 (user)
const LURE_START = tile(45, 32);
const LURE_END = tile(45, 29);
const LURE_DOWN = 6.0;
// puts the 6s in the pocket while the collector goes for eggs (user)
const POCKET = tile(38, 30);
const SIX = 1;
const FORTY_TWO = 5;
const TO_POCKET_BY = 12.0;
// from the pocket to here, then on x <= 26 to the eggs, out of the 18s's sight (user)
const OUT_OF_EIGHTEEN_SIGHT = tile(26, 38);
const EGG_WAIT = tile(18, 46);
// the eggs west of this stay out of the healers' sight
const EAST_EDGE = 23;
// 5 reds are enough (user), and more top the hopper back up between the shots on the 42s
const REDS_WANTED = 7;
const OTHERS_WANTED = 8;
const HOPPER_SIZE = 5;
// the first call's eggs stop dropping at 30.0
const LEAVE_BY = 28.2;
const WEST_OF_WEST_CANNON = tile(17, 36);
const WEST_SIDE_NORTH = tile(18, 28);
const AT_CONVERTER = tile(COLLECTOR_CONVERTER.x, COLLECTOR_CONVERTER.y + 1);
const EAST_CANNON_APPROACH = tile(37, 29);

/**
 * Wave 7 X. Lures the 6s down x=45 to the healer player and leaves it in the pocket, then takes the first call's eggs
 * on the west side, out of the healers' sight, and converts them unless they're red. Loads the east hopper and shoots
 * reds at the 42s before the main's stall, topping the hopper up and keeping 1 loaded, then any healer during it (user).
 */
export default teammateScript({
  id: "w7-x-coll",
  name: "W7 X coll",
  role: "collector",
  waves: [7],
  *run(c) {
    c.keepCalling();
    yield* lureTheSix(c);
    yield* toTheHopper(c);
    yield* topUpBeforeStall(c);
    yield* shootAtTheCannon(c, EAST_LAUNCHER, shotsAtHealer(c, EAST_LAUNCHER, FORTY_TWO));
  },
});

/**
 * Shoots reds at the 42s, lured onto the defender by the cannon, as many as the cannon can spare before the stall (user),
 * and loads the reds still carried once there's room.
 */
function* topUpBeforeStall(c: PlayerApi): ScriptSteps {
  const plan = shotsAtHealer(c, EAST_LAUNCHER, FORTY_TWO);
  while (!clickLandsInStall(c) && c.game.healers.some(({ dying }) => !dying)) {
    const reds = c.me.count("red-egg");
    if (reds > 0 && c.game.eggsLoaded("red") < HOPPER_SIZE) {
      yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
      yield* c.waitUntil(() => c.me.count("red-egg") < reds);
    } else if (plan.holdFire?.() === false && c.game.eggsLoaded("red") > 0) {
      yield* c.shoot(EAST_LAUNCHER, "red", "healer");
    } else {
      yield* c.wait();
    }
  }
}

// brings the 6s down x=45 until the healer player poisons it, then into the pocket
function* lureTheSix(c: PlayerApi): ScriptSteps {
  yield* c.send(c.clicks.walk(LURE_START));
  yield* c.waitUntilTime(LURE_DOWN);
  yield* c.send(c.clicks.walk(LURE_END));
  const poisoned = () => c.game.healers.some(({ id, foodsEaten }) => id === SIX && foodsEaten > 0);
  yield* c.waitUntil(() => poisoned() || c.time >= TO_POCKET_BY, Infinity);
  yield* c.walkTo(POCKET);
}

// takes eggs on the west side, converts them, and loads the east hopper
function* toTheHopper(c: PlayerApi): ScriptSteps {
  yield* c.walkTo(OUT_OF_EIGHTEEN_SIGHT);
  yield* c.send(c.clicks.walk(EGG_WAIT));
  const wanted = (yield* hearEgg(c)) === "red-egg" ? REDS_WANTED : OTHERS_WANTED;
  yield* takeEggs(
    c,
    wanted,
    () => c.time >= LEAVE_BY,
    (spot) => spot.x <= EAST_EDGE,
  );
  yield* c.send(c.clicks.emptyBag());
  if (c.me.count("blue-egg") + c.me.count("green-egg") === 0) {
    yield* c.walkTo(HIDDEN_RUN);
    yield* c.walkTo(EAST_CANNON_APPROACH);
  } else {
    yield* c.walkTo(WEST_OF_WEST_CANNON);
    yield* c.walkTo(WEST_SIDE_NORTH);
    yield* c.walkTo(AT_CONVERTER);
    yield* convertToRed(c);
  }
  yield* loadReds(c, EAST_HOPPER);
}
