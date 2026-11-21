import { teammateScript, tile, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import { clickLandsInStall, hearEgg, heardEgg, loadedEgg, shootDuringStall, waitForHealerOut } from "ba-sim/strats";
import { EAST_HOPPER, EAST_LAUNCHER, NORTH_WEST_OF_TRAP } from "ba-sim/tiles";

const EAST_WALL = tile(47, 34);
const NORTH_EAST_OF_CANNON = tile(43, 30);
// a stop on the way to the lure tile, after loading the hopper
const WEST_OF_HOPPER = tile(39, 31);
// where the 36s spawn lures to, down the x = 37 lane
const LURE_THE_36S = tile(37, 29);
const THIRTY_SIX_SECOND = 5;
const STEP_OUT = 28.8;
const CALL_CHANGE = 30.6;
const WANTED_EGGS = 2;
// the shrink holds a red or green first call through 31.8, and the call changes at 32.4
const LAST_LANDING_ON_THE_HELD_CALL = 53;
// leaves time to reach the hopper's area before the 36s spawns
const LAST_LANDING_AFTER_BLUE = 56;
// from the 36s's spawn, for the recorded early load
const LEAVE_HOPPER_TICKS = 4;
const TO_THE_LURE_TICKS = 5;
const TO_THE_LAUNCHER_TICKS = 9;
const SEARCH_RADIUS = 4;

function clearOfDefender(spot: Tile): boolean {
  return spot.x >= NORTH_WEST_OF_TRAP.x && !(spot.x === NORTH_WEST_OF_TRAP.x && spot.y === NORTH_WEST_OF_TRAP.y);
}

// Returns the nearest called egg that doesn't mean phasing the defender, 1 north-west of the trap: not on their tile or past it.
function nearestCalledEgg(c: PlayerApi): Tile | undefined {
  const { x, y } = c.me.position;
  const spots: Tile[] = [];
  for (let dx = -SEARCH_RADIUS; dx <= SEARCH_RADIUS; dx++) {
    for (let dy = -SEARCH_RADIUS; dy <= SEARCH_RADIUS; dy++) {
      const spot = tile(x + dx, y + dy);
      if (clearOfDefender(spot) && c.game.groundAt(spot).some(({ kind }) => kind === heardEgg(c))) {
        spots.push(spot);
      }
    }
  }
  const distance = (spot: Tile) => Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y));
  return spots.sort((p, q) => distance(p) - distance(q))[0];
}

// the tick a pickup clicked now lands, a tick after the player arrives at 2 tiles a tick
function pickupLandsOn(c: PlayerApi, spot: Tile): number {
  const { x, y } = c.me.position;
  return c.game.tick + Math.ceil(Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y)) / 2) + 1;
}

// Blue eggs don't help this strat, so a blue first call waits for the next call, which then holds until the collector must
// leave.
// A red or green first call holds until the main's shrink ends, and an egg landing after that would explode.
function* grabEggs(c: PlayerApi): ScriptSteps {
  const blueFirst = (yield* hearEgg(c)) === "blue-egg";
  const lastLanding = blueFirst ? LAST_LANDING_AFTER_BLUE : LAST_LANDING_ON_THE_HELD_CALL;
  yield* c.waitUntilTime(blueFirst ? CALL_CHANGE : STEP_OUT);
  while (c.me.bagEggs < WANTED_EGGS && c.game.tick < lastLanding) {
    const spot = nearestCalledEgg(c);
    if (spot === undefined) {
      yield* c.wait();
    } else if (pickupLandsOn(c, spot) > lastLanding) {
      break;
    } else {
      const landsOn = pickupLandsOn(c, spot);
      const before = c.me.bagEggs;
      yield* c.send(c.clicks.take(spot, heardEgg(c)!));
      yield* c.waitUntil(() => c.me.bagEggs > before || c.game.tick >= landsOn, Infinity);
    }
  }
  yield* c.send(c.clicks.emptyBag());
}

// With a spare egg, a shot before the cape is free, as long as one stays loaded for the stall to hold.
function* shootSpareEggs(c: PlayerApi): ScriptSteps {
  while (!clickLandsInStall(c)) {
    const egg = loadedEgg(c);
    if (egg !== null && c.game.eggsLoaded(egg) > 1) {
      yield* c.shoot(EAST_LAUNCHER, egg, "healer");
    } else {
      yield* c.wait();
    }
  }
}

/**
 * Grabs 1 or 2 eggs by the trap, then lures the 36s, late or not, to just west of the east cannon. It loads the hopper just
 * after the 36s spawns, which readies the eggs a little sooner, then shoots.
 */
export default teammateScript({
  id: "w6-57s-collector",
  name: "57s collector",
  role: "collector",
  waves: [6],
  *run(c) {
    c.keepCalling();
    yield* c.send(c.clicks.walk(EAST_WALL));
    yield* grabEggs(c);
    yield* c.send(c.clicks.walk(NORTH_EAST_OF_CANNON));
    yield* c.waitUntilTime(36.0);
    yield* waitForHealerOut(c, THIRTY_SIX_SECOND);
    const spawned = c.game.tick;
    yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
    yield* c.waitUntil(() => c.game.tick >= spawned + LEAVE_HOPPER_TICKS, Infinity);
    yield* c.send(c.clicks.walk(WEST_OF_HOPPER));
    yield* c.waitUntil(() => c.game.tick >= spawned + TO_THE_LURE_TICKS, Infinity);
    yield* c.send(c.clicks.walk(LURE_THE_36S));
    yield* c.waitUntil(() => c.game.tick >= spawned + TO_THE_LAUNCHER_TICKS, Infinity);
    yield* c.send(c.clicks.openLauncher(EAST_LAUNCHER));
    yield* shootSpareEggs(c);
    yield* shootDuringStall(c, EAST_LAUNCHER);
  },
});
