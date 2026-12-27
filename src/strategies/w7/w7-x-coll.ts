import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import {
  type CannonPlan,
  clickInKnownStall,
  eggsToEastCannon,
  keepsLastEgg,
  loadReds,
  shootAtTheCannon,
  shotsAtHealer,
  takeWestEggs,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { collectorRedShots, redsCall, xSevenCalledCapeClick } from "ba-sim/presets";
import { EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT } from "ba-sim/tiles";
import { HOPPER_CAP } from "ba-sim/mechanics";
const FORTY_TWO = 5;

/**
 * Lure the 6s down x=45 to the healer, leave it in the pocket. Grab first call eggs from the west, convert if not red,
 * load east hopper.
 * Shoot reds at the 42s before main's stall (keep 1 loaded), then any healer during it.
 */
export default collectorScript({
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

// 6s sees you here and follows you down x=45
const LURE_START = tile(45, 32);
const LURE_END = tile(45, 29);
const LURE_DOWN = 6.0;
// leave the 6s in the pocket here before going for eggs
const POCKET = tile(38, 30);
const SIX = 1;
const TO_POCKET_BY = 12.0;

function* lureTheSix(c: CollectorApi): ScriptSteps {
  yield* c.startWalking(LURE_START);
  yield* c.waitUntilTime(LURE_DOWN);
  yield* c.startWalking(LURE_END);
  const poisoned = () => c.game.healers.some(({ id, foodsEaten }) => id === SIX && foodsEaten > 0);
  yield* c.waitUntil(() => poisoned() || c.time >= TO_POCKET_BY, Infinity);
  yield* c.walkTo(POCKET);
}

// go here from the pocket, then stay on x <= 26, out of the 18s's los
const OUT_OF_EIGHTEEN_SIGHT = tile(26, 38);
// only 5 fit and you don't load again, but going for 7 worked out better
const REDS_WANTED = 7;
const OTHERS_WANTED = 8;
// first call eggs stop dropping at 30.0
const LEAVE_BY = 28.2;
const WEST_OF_WEST_CANNON = tile(17, 36);
const WEST_SIDE_NORTH = tile(18, 28);

// Grab eggs on the west side, convert if needed, load the east hopper. Call how many reds as soon as you know. Returns
// how many were loaded.
function* toTheHopper(c: CollectorApi): ScriptSteps<number> {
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

// reds the hopper will take. you won't load again, so the last one is saved for the stall
function hopperReds(c: CollectorApi): number {
  return Math.min(c.me.count("red-egg"), HOPPER_CAP);
}

/** Shoot your share of reds at the 42s while def lures it by the cannon, with the launcher already open. */
function* shootBeforeStall(c: CollectorApi, plan: CannonPlan, shots: number): ScriptSteps {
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
