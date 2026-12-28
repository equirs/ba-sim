import { collectorScript, tile, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, TICK, stopWhen } from "ba-sim/utils/basics";
import {
  convertToRed,
  eggsHeld,
  loadReds,
  nearestEgg,
  shootDuringStall,
  shootOnTimes,
  takeEggs,
  WEST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { penanceStep } from "ba-sim/utils/movement";
import { luredOntoRole, spawnHideDue, watchTargets } from "ba-sim/utils/penance";
import { lureLateSpawn, sixtySixReservesBehind, unluredSpawn } from "ba-sim/presets";
import { AT_CONVERTER, WEST_HOPPER, WEST_LAUNCHER } from "ba-sim/tiles";
import { SPELL_RANGE, FIRST_CALL_CHANGE } from "ba-sim/mechanics";
// 6s sees you here and lures on you, then go 2s out of los
const IN_SPAWN_SIGHT = tile(39, 32);
const OUT_OF_SIGHT = tile(39, 30);
const SIX_SPAWN = 6.0;
// in healer spawn los east of the cannon, off the healers' tiles. path goes around the north of the cannon
const LATE_LURE_TILE = tile(26, 32);

/**
 * Lure the 6s down x=39, cast on it, then red click mushrooms to bring it east and back without getting sprayed. Pocket
 * it nw of the poison pool until healer rps it.
 * Grab reds from trap in the meantime, or greens to convert if there's no red call. Load the west hopper, shoot on the
 * team's times.
 */
export default collectorScript({
  id: "w10-x-66s-coll",
  name: "X 66s coll",
  role: "collector",
  waves: [10],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.startWalking(IN_SPAWN_SIGHT);
    yield* c.waitUntilTime(SIX_SPAWN);
    yield* c.startWalking(OUT_OF_SIGHT);
    yield* redXSix(c);
    yield* pocketSix(c);
    // a healer on main can line up with you, so keep an eye on them
    yield* watchTargets(c, loadTheCannon(c));
    // main and def are busy, so lure a late reserve yourself
    let shooting = sixtySixReservesBehind(c) ? shootDuringStall(c, WEST_LAUNCHER) : shootOnPlan(c);
    while (yield* stopWhen(() => lateLureDue(c), shooting)) {
      yield* lureLateSpawn(c, LATE_LURE_TILE);
      yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
      shooting = shootDuringStall(c, WEST_LAUNCHER);
    }
    yield* fetchEggsForLeftovers(c, WEST_SIDE_CANNON);
  },
});

const SIX = 1;
const CAST_BY = 12.0;
const SPIKES = "Get-Spikes";
// once the 6s is this close, go to the east mushroom, then back past it to the far sw one
const EAST_MUSHROOM = tile(49, 32);
const LEAVE_EAST = 4;
const LEAVE_EAST_BY = 16.2;
const SOUTH_EAST_STEP = tile(49, 31);
const SOUTH_WEST_MUSHROOM = tile(40, 20);
const LEAVE_SOUTH_WEST = 3;
const LEAVE_SOUTH_WEST_BY = 21.0;
// east around the poison pool to pocket the 6s on its nw side, then north to the eggs by trap, out of healer spawn los
const AROUND_THE_POOL = tile(45, 24);
const BY_THE_TRAP = tile(43, 31);

// cast on the 6s once it's in range, then red click mushrooms past it so it can't spray you
function* redXSix(c: CollectorApi): ScriptSteps {
  const inRange = () => {
    const six = c.game.healer(SIX);
    return six !== undefined && sixWithin(c, SPELL_RANGE) && c.game.npcCanSee(six.position, c.me.position);
  };
  yield* c.waitUntil(() => inRange() || c.time >= CAST_BY);
  yield* c.send(c.clicks.cast({ kind: "healer", id: SIX }, "Earth Strike"));
  yield* c.waitUntil(() => sixWithin(c, LEAVE_EAST) || c.time >= LEAVE_EAST_BY);
  yield* c.send(c.clicks.scenery(EAST_MUSHROOM, SPIKES));
  yield* c.waitUntil(() => c.ticksToArrive() === 0);
  yield* c.startWalking(SOUTH_EAST_STEP);
  yield* c.waitUntil(() => sixWithin(c, LEAVE_SOUTH_WEST) || c.time >= LEAVE_SOUTH_WEST_BY);
  yield* c.send(c.clicks.scenery(SOUTH_WEST_MUSHROOM, SPIKES));
  yield* c.waitUntil(() => c.ticksToArrive() === 0);
  yield* c.walkTo(AROUND_THE_POOL);
  yield* c.startWalking(BY_THE_TRAP);
}

function sixWithin(c: CollectorApi, reach: number): boolean {
  const six = c.game.healer(SIX);
  return six !== undefined && chebyshev(six.position, c.me.position) <= reach;
}

const LATEST_POCKET = 37.2;
const THIRTY_SIX_SPAWN = 36.0;
const EGGS_EACH = 2;

// Grab eggs without unpocketing the 6s until healer comes to rp it. Take any color in first call: blues turn green,
// then all greens turn red. Only take red or green in second call.
function* pocketSix(c: CollectorApi): ScriptSteps {
  const released = () => rpReached(c) || c.time >= LATEST_POCKET - TICK / 2;
  // main lures the 36s, so don't let it see you
  const hiding = () => spawnHideDue(c, THIRTY_SIX_SPAWN, BY_THE_TRAP);
  const allowed = (spot: Tile) => keepsPocketed(c, spot);
  yield* takeEggs(c, EGGS_EACH, () => released() || hiding() || c.time >= FIRST_CALL_CHANGE - 2 * TICK, allowed);
  if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
  }
  // blue is followed by green or red, so stand on a green
  const green = c.heard === "blue-egg" ? nearestEgg(c, "green-egg", { allowed }) : undefined;
  if (green !== undefined && !released()) {
    yield* c.startWalking(green);
  }
  yield* c.waitUntil(() => released() || c.time >= FIRST_CALL_CHANGE + TICK);
  if (wantedEgg(c)) {
    yield* takeEggs(c, c.me.bagEggs + EGGS_EACH, () => released() || hiding(), allowed);
  }
  yield* waitForRp(c, released);
}

// healer is beside the 6s, or it doesn't need an rp
function rpReached(c: CollectorApi): boolean {
  const six = c.game.healer(SIX);
  if (six === undefined || sixDone(c)) {
    return true;
  }
  return c.game.players("healer").some(({ position }) => chebyshev(position, six.position) <= 1);
}

// 6s's total foods once healer rps it in second call
const SIX_FOODS = 4;

function sixDone(c: CollectorApi): boolean {
  const six = c.game.healer(SIX);
  return six === undefined || six.dying || six.foodsEaten >= SIX_FOODS;
}

// whether the 6s stays pocketed if you walk there
function keepsPocketed(c: CollectorApi, spot: Tile): boolean {
  const six = c.game.healer(SIX);
  return six === undefined || sameTile(penanceStep(c, six.position, spot), six.position);
}

function wantedEgg(c: CollectorApi): boolean {
  const egg = c.heard;
  return egg === "red-egg" || egg === "green-egg";
}

// south of the pocketed 6s, then west of it on the way to the converter
const SOUTH_OF_THE_POCKET = tile(43, 26);
const WEST_OF_THE_POCKET = tile(40, 24);

// If you need to convert, wait south of the 6s and leave west once healer blocks it from following you. If you have
// reds, wait by trap.
function* waitForRp(c: CollectorApi, released: () => boolean): ScriptSteps {
  if (released()) {
    return;
  }
  const south = !redsHeld(c) && keepsPocketed(c, SOUTH_OF_THE_POCKET) && !c.game.healerSpawnCanSee(SOUTH_OF_THE_POCKET);
  const wait = south ? SOUTH_OF_THE_POCKET : BY_THE_TRAP;
  if (!sameTile(c.me.position, wait)) {
    yield* c.startWalking(wait);
  }
  if (!south) {
    yield* c.waitUntil(released);
    return;
  }
  yield* c.waitUntil(() => sixDone(c) || c.time >= LATEST_POCKET - TICK / 2 || (arrived(c) && westBlocked(c)));
  yield* c.startWalking(WEST_OF_THE_POCKET);
}

function redsHeld(c: CollectorApi): boolean {
  return c.me.count("red-egg") > 0 || (c.me.bagEggs > 0 && c.heard === "red-egg");
}

function arrived(c: CollectorApi): boolean {
  return c.ticksToArrive() === 0;
}

// whether the 6s stays put while you walk west to the converter
function westBlocked(c: CollectorApi): boolean {
  const west = stepsTo(c.me.position, WEST_OF_THE_POCKET);
  return [...west, ...stepsTo(WEST_OF_THE_POCKET, AT_CONVERTER)].every((spot) => keepsPocketed(c, spot));
}

// tiles you walk over, diagonals first
function stepsTo(from: Tile, to: Tile): Tile[] {
  const steps: Tile[] = [];
  let at = from;
  while (!sameTile(at, to)) {
    at = tile(at.x + Math.sign(to.x - at.x), at.y + Math.sign(to.y - at.y));
    steps.push(at);
  }
  return steps;
}

const THIRTY_SIX_PICKED = 36.6;
// a 6s following you can't stand beside you on the ramp
const RAMP = tile(21, 31);
const OPEN_LAUNCHER = 46.8;

// convert if you didn't get reds, load the hopper, open the launcher. until the 36s has a target, go west along the row
// out of its los
function* loadTheCannon(c: CollectorApi): ScriptSteps {
  if (c.time < THIRTY_SIX_PICKED - TICK / 2 && c.me.position.y > BY_THE_TRAP.y) {
    yield* c.walkTo(tile(c.me.position.x, BY_THE_TRAP.y));
  }
  if (!redsHeld(c) && eggsHeld(c) + c.me.bagEggs > 0) {
    if (c.me.destination !== null && sameTile(c.me.destination, WEST_OF_THE_POCKET)) {
      yield* c.waitUntil(() => c.ticksToArrive() <= 1);
    }
    yield* convertForReds(c);
  } else if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
    yield* c.wait();
  }
  yield* loadReds(c, WEST_HOPPER);
  // if a healer is on you, use the ramp to keep it off the launcher
  if (c.game.healers.some((healer) => !healer.dying && luredOntoRole(c, healer, "collector"))) {
    yield* c.walkTo(RAMP);
    yield* c.waitUntilTime(OPEN_LAUNCHER);
  }
  yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
}

// must load before main capes, loading on the same tick doesn't count
const LOADED_BY = 49.8;
// time to convert and empty the bag, then walk around the cannon and load
const CONVERT_ROUND = 1.8;
const TO_THE_HOPPER = 6.6;

// Convert first call blues to green while second call greens stay in the bag, then convert them all to red (reds turn
// back into greens). If there isn't time for both, convert the greens together with the blues and leave those green.
function* convertForReds(c: CollectorApi): ScriptSteps {
  const blues = c.me.count("blue-egg") > 0;
  yield* c.send(c.clicks.convertEggs());
  yield* c.wait();
  const lastRound = c.time + c.ticksToArrive() * TICK + (blues ? 2 : 1) * CONVERT_ROUND;
  if (!blues || lastRound + TO_THE_HOPPER > LOADED_BY) {
    if (c.me.bagEggs > 0) {
      yield* c.send(c.clicks.emptyBag(), ...c.clicks.again());
    }
    yield* converted(c);
    return;
  }
  yield* converted(c);
  yield* c.send(c.clicks.emptyBag());
  yield* convertToRed(c);
}

// longest walk to the converter plus one convert
const CONVERT_TICKS = 30;

// wait for the eggs to convert
function* converted(c: CollectorApi): ScriptSteps {
  const held = (egg: "blue-egg" | "green-egg" | "red-egg") => c.me.count(egg);
  const before = [held("blue-egg"), held("green-egg"), held("red-egg")].join();
  yield* c.waitUntil(() => [held("blue-egg"), held("green-egg"), held("red-egg")].join() !== before, CONVERT_TICKS);
}

// if you have a second red, shoot it before main's stall
const SPARE_SHOT = 49.8;
const SHOTS = [52.8, 55.8, 58.8, 61.8];

function* shootOnPlan(c: CollectorApi): ScriptSteps {
  if (c.game.eggsLoaded("red") > 1) {
    yield* c.waitUntilTime(SPARE_SHOT);
    yield* c.shoot(WEST_LAUNCHER, "red", "healer");
  }
  yield* shootOnTimes(c, WEST_LAUNCHER, SHOTS);
}

const LATE_LURE_LEAD = 2.4;

function lateLureDue(c: CollectorApi): boolean {
  const spawn = unluredSpawn(c);
  return spawn !== undefined && c.time >= spawn - LATE_LURE_LEAD - TICK / 2;
}
