import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  type CannonPlan,
  clickInKnownStall,
  collectorRedShots,
  eggsToEastCannon,
  keepsLastEgg,
  loadReds,
  redsCall,
  shootAtTheCannon,
  shotsAtHealer,
  takeWestEggs,
  xSevenCalledCapeClick,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/strats";
import { EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT } from "ba-sim/tiles";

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
// 5 reds fill the hopper, which isn't loaded again (user), and taking 7 did better than 5 (200 seeds)
const REDS_WANTED = 7;
const OTHERS_WANTED = 8;
// the first call's eggs stop dropping at 30.0
const LEAVE_BY = 28.2;
const HOPPER_SIZE = 5;
const WEST_OF_WEST_CANNON = tile(17, 36);
const WEST_SIDE_NORTH = tile(18, 28);

/**
 * Wave 7 X. Lures the 6s down x=45 to the healer player and leaves it in the pocket, then takes the first call's eggs
 * on the west side, out of the healers' sight, and converts them unless they're red. Loads the east hopper and shoots
 * reds at the 42s before the main's stall, topping the hopper up and keeping 1 loaded, then any healer during it (user).
 */
export default teammateScript({
  id: "w7-x-coll",
  name: "X coll",
  role: "collector",
  waves: [7],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* lureTheSix(c);
    const reds = yield* toTheHopper(c);
    const plan = { ...shotsAtHealer(c, EAST_LAUNCHER, FORTY_TWO), stallClick: () => xSevenCalledCapeClick(c) };
    yield* shootBeforeStall(c, plan, collectorRedShots(reds));
    yield* shootAtTheCannon(c, EAST_LAUNCHER, plan);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

/**
 * Shoots reds at the 42s, lured onto the defender by the cannon, the shots its call left the collector before the stall
 * (user), waiting with the launcher open.
 */
function* shootBeforeStall(c: PlayerApi, plan: CannonPlan, shots: number): ScriptSteps {
  let shot = 0;
  while (shot < shots && !clickInKnownStall(c, plan) && c.game.healers.some(({ dying }) => !dying)) {
    if (plan.holdFire?.() === false && !keepsLastEgg(c, "red")) {
      yield* c.shoot(EAST_LAUNCHER, "red", "healer");
      shot++;
    } else if (!c.me.launcherOpen) {
      yield* c.send(c.clicks.openLauncher(EAST_LAUNCHER));
      yield* c.waitUntil(() => c.me.launcherOpen || c.me.idle);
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

// Takes eggs on the west side, converts the others, loads the east hopper, and returns the reds it loads. Calls them
// once known: after the take, or the convert (user).
function* toTheHopper(c: PlayerApi): ScriptSteps<number> {
  yield* c.walkTo(OUT_OF_EIGHTEEN_SIGHT);
  const done = () => c.time >= LEAVE_BY;
  yield* takeWestEggs(c, { wait: WEST_EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done });
  const converts = c.me.count("green-egg") + c.me.count("blue-egg") > 0;
  if (!converts) {
    c.chat(redsCall(hopperReds(c)));
  }
  yield* eggsToEastCannon(c, [WEST_OF_WEST_CANNON, WEST_SIDE_NORTH]);
  const reds = hopperReds(c);
  if (converts) {
    c.chat(redsCall(reds));
  }
  yield* loadReds(c, EAST_HOPPER);
  return reds;
}

// the reds the hopper takes, which isn't loaded again so the calls keep its last red for the stall (user)
function hopperReds(c: PlayerApi): number {
  return Math.min(c.me.count("red-egg"), HOPPER_SIZE);
}
