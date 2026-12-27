import { collectorScript, tile, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { sameTile } from "ba-sim/utils/basics";
import {
  clickLandsInStall,
  loadedEgg,
  nearestEgg,
  pickupLandsOn,
  shootDuringStall,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { waitForHealerOut } from "ba-sim/utils/wave-end";
import { EAST_HOPPER, EAST_LAUNCHER, NORTH_WEST_OF_TRAP } from "ba-sim/tiles";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";

const EAST_WALL = tile(47, 34);
const NORTH_EAST_OF_CANNON = tile(43, 30);
// stop here on the way to the lure tile, after loading
const WEST_OF_HOPPER = tile(39, 31);
// lure the 36s here, down the x = 37 lane
const LURE_THE_36S = tile(37, 29);
const THIRTY_SIX_SECOND = 5;
// counting from the 36s spawn, for the early load
const LEAVE_HOPPER_TICKS = 4;
const TO_THE_LURE_TICKS = 5;
const TO_THE_LAUNCHER_TICKS = 9;

/** Grab 1-2 eggs by the trap, lure the 36s to just west of the east cannon. Load right after it spawns, then shoot. */
export default collectorScript({
  id: "w6-57s-coll",
  name: "57s coll",
  role: "collector",
  waves: [6],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.startWalking(EAST_WALL);
    yield* grabEggs(c);
    yield* c.startWalking(NORTH_EAST_OF_CANNON);
    yield* c.waitUntilTime(36.0);
    yield* waitForHealerOut(c, THIRTY_SIX_SECOND);
    const spawned = c.game.tick;
    yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
    yield* c.waitUntil(() => c.game.tick >= spawned + LEAVE_HOPPER_TICKS, Infinity);
    yield* c.startWalking(WEST_OF_HOPPER);
    yield* c.waitUntil(() => c.game.tick >= spawned + TO_THE_LURE_TICKS, Infinity);
    yield* c.startWalking(LURE_THE_36S);
    yield* c.waitUntil(() => c.game.tick >= spawned + TO_THE_LAUNCHER_TICKS, Infinity);
    yield* c.send(c.clicks.openLauncher(EAST_LAUNCHER));
    yield* shootSpareEggs(c);
    yield* shootDuringStall(c, EAST_LAUNCHER);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

const STEP_OUT = 28.8;
const WANTED_EGGS = 2;
// main's shrink holds a red/green first call through 31.8, changes at 32.4
const LAST_LANDING_ON_THE_HELD_CALL = 53;
// leaves time to get near the hopper before the 36s spawns
const LAST_LANDING_AFTER_BLUE = 56;
const SEARCH_RADIUS = 4;

// Blues are useless here, so if first call is blue, wait for the next one. Red/green holds until the main's shrink
// ends, any egg landing after that would explode.
function* grabEggs(c: CollectorApi): ScriptSteps {
  const first = yield* c.hearCall();
  // call the egg asap, e.g. "r" for red
  c.chat(first.charAt(0));
  const blueFirst = first === "blue-egg";
  const lastLanding = blueFirst ? LAST_LANDING_AFTER_BLUE : LAST_LANDING_ON_THE_HELD_CALL;
  yield* c.waitUntilTime(blueFirst ? FIRST_CALL_CHANGE : STEP_OUT);
  while (c.me.bagEggs < WANTED_EGGS && c.game.tick < lastLanding) {
    const spot = nearestEgg(c, c.heard, { radius: SEARCH_RADIUS, allowed: clearOfDefender });
    if (spot === undefined) {
      yield* c.wait();
    } else if (pickupLandsOn(c, spot) > lastLanding) {
      break;
    } else {
      const landsOn = pickupLandsOn(c, spot);
      const before = c.me.bagEggs;
      yield* c.send(c.clicks.take(spot, c.heard!));
      yield* c.waitUntil(() => c.me.bagEggs > before || c.game.tick >= landsOn, Infinity);
    }
  }
  yield* c.send(c.clicks.emptyBag());
}

// skip eggs that would make you phase the def (1nw of trap), i.e. on their tile or past it
function clearOfDefender(spot: Tile): boolean {
  return spot.x >= NORTH_WEST_OF_TRAP.x && !sameTile(spot, NORTH_WEST_OF_TRAP);
}

// with a spare egg you can shoot before the cape, just keep one loaded for the stall
function* shootSpareEggs(c: CollectorApi): ScriptSteps {
  while (!clickLandsInStall(c)) {
    const egg = loadedEgg(c);
    if (egg !== null && c.game.eggsLoaded(egg) > 1) {
      yield* c.shoot(EAST_LAUNCHER, egg, "healer");
    } else {
      yield* c.wait();
    }
  }
}
