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
import { luredOntoRole, spawnHideDue } from "ba-sim/utils/penance";
import { lureLateSpawn, sixtySixReservesBehind, unluredSpawn } from "ba-sim/presets";
import { AT_CONVERTER, WEST_HOPPER, WEST_LAUNCHER } from "ba-sim/tiles";
import { SPELL_RANGE, FIRST_CALL_CHANGE } from "ba-sim/mechanics";

const SIX = 1;
// in the spawn's sight, so the 6s picks the collector, then 2 south out of it after the spawn
const IN_SPAWN_SIGHT = tile(39, 32);
const OUT_OF_SIGHT = tile(39, 30);
const SIX_SPAWN = 6.0;
const CAST_BY = 12.0;
const SPIKES = "Get-Spikes";
// the 6s this close sends the collector to the east mushroom, then back past it to the far south-west one
const EAST_MUSHROOM = tile(49, 32);
const LEAVE_EAST = 4;
const LEAVE_EAST_BY = 16.2;
const SOUTH_EAST_STEP = tile(49, 31);
const SOUTH_WEST_MUSHROOM = tile(40, 20);
const LEAVE_SOUTH_WEST = 3;
const LEAVE_SOUTH_WEST_BY = 21.0;
// east around the poison pool, which pockets the 6s on its north-west side, then north by the trap's eggs, out of the
// healer spawn's sight
const AROUND_THE_POOL = tile(45, 24);
const BY_THE_TRAP = tile(43, 31);
// south of the pocketed 6s, then west of it on the way to the converter
const SOUTH_OF_THE_POCKET = tile(43, 26);
const WEST_OF_THE_POCKET = tile(40, 24);
// the 6s's foods once the healer player rps it in the second call
const SIX_FOODS = 4;
const LATEST_POCKET = 37.2;
const THIRTY_SIX_SPAWN = 36.0;
const THIRTY_SIX_PICKED = 36.6;
const EGGS_EACH = 2;
// the ramp, which the 6s following the collector can't stand beside
const RAMP = tile(21, 31);
const OPEN_LAUNCHER = 46.8;
// a load on the tick the main capes doesn't count, so the reds go in before
const LOADED_BY = 49.8;
// a convert round and the bag's empty after it, then the walk around the cannon from the converter to load the hopper
const CONVERT_ROUND = 1.8;
const TO_THE_HOPPER = 6.6;
// the longest walk to the converter and a round there
const CONVERT_TICKS = 30;
// a second red is a spare, shot before the main's stall
const SPARE_SHOT = 49.8;
const SHOTS = [52.8, 55.8, 58.8, 61.8];
// in the spawn's sight east of the cannon, off the healers' tiles, a run around the north of the cannon
const LATE_LURE_TILE = tile(26, 32);
const LATE_LURE_LEAD = 2.4;

/**
 * Wave 10 X 66s. Lures the 6s down x=39 and casts at it, then red clicks the mushrooms to bring it east and back
 * without a spray, pocketing it north-west of the poison pool. Keeps it there for the healer player's rp, taking the
 * trap's reds, or greens to convert when no red is called. Loads the west hopper, then shoots on the team's times.
 */
export default collectorScript({
  id: "w10-x-66s-coll",
  name: "X 66s coll",
  role: "collector",
  waves: [10],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.send(c.clicks.walk(IN_SPAWN_SIGHT));
    yield* c.waitUntilTime(SIX_SPAWN);
    yield* c.send(c.clicks.walk(OUT_OF_SIGHT));
    yield* redXSix(c);
    yield* pocketSix(c);
    yield* loadTheCannon(c);
    // with the main and defender busy, the collector lures a late reserve
    let shooting = sixtySixReservesBehind(c) ? shootDuringStall(c, WEST_LAUNCHER) : shootOnPlan(c);
    while (yield* stopWhen(() => lateLureDue(c), shooting)) {
      yield* lureLateSpawn(c, LATE_LURE_TILE);
      yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
      shooting = shootDuringStall(c, WEST_LAUNCHER);
    }
    yield* fetchEggsForLeftovers(c, WEST_SIDE_CANNON);
  },
});

// casts at the 6s once in range, then red clicks mushrooms past it, so it can't spray the collector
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
  yield* c.send(c.clicks.walk(SOUTH_EAST_STEP));
  yield* c.waitUntil(() => sixWithin(c, LEAVE_SOUTH_WEST) || c.time >= LEAVE_SOUTH_WEST_BY);
  yield* c.send(c.clicks.scenery(SOUTH_WEST_MUSHROOM, SPIKES));
  yield* c.waitUntil(() => c.ticksToArrive() === 0);
  yield* c.walkTo(AROUND_THE_POOL);
  yield* c.send(c.clicks.walk(BY_THE_TRAP));
}

function sixWithin(c: CollectorApi, reach: number): boolean {
  const six = c.game.healer(SIX);
  return six !== undefined && chebyshev(six.position, c.me.position) <= reach;
}

// Takes eggs on tiles that keep the 6s pocketed until the healer player comes for its rp. The first call's eggs go in
// whatever their color: blues for a blue then green call, which convert to green, then all greens to red. The second
// call's go in when red or green.
function* pocketSix(c: CollectorApi): ScriptSteps {
  const released = () => rpReached(c) || c.time >= LATEST_POCKET - TICK / 2;
  // the 36s mustn't see the collector, so the main lures it
  const hiding = () => spawnHideDue(c, THIRTY_SIX_SPAWN, BY_THE_TRAP);
  const allowed = (spot: Tile) => keepsPocketed(c, spot);
  yield* takeEggs(c, EGGS_EACH, () => released() || hiding() || c.time >= FIRST_CALL_CHANGE - 2 * TICK, allowed);
  if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
  }
  // after a blue call the next is green or red, so the collector stands on a green for it
  const green = c.heard === "blue-egg" ? nearestEgg(c, "green-egg", { allowed }) : undefined;
  if (green !== undefined && !released()) {
    yield* c.send(c.clicks.walk(green));
  }
  yield* c.waitUntil(() => released() || c.time >= FIRST_CALL_CHANGE + TICK);
  if (wantedEgg(c)) {
    yield* takeEggs(c, c.me.bagEggs + EGGS_EACH, () => released() || hiding(), allowed);
  }
  yield* waitForRp(c, released);
}

// whether the healer player is beside the 6s, or it needs no rp
function rpReached(c: CollectorApi): boolean {
  const six = c.game.healer(SIX);
  if (six === undefined || sixDone(c)) {
    return true;
  }
  return c.game.players("healer").some(({ position }) => chebyshev(position, six.position) <= 1);
}

function sixDone(c: CollectorApi): boolean {
  const six = c.game.healer(SIX);
  return six === undefined || six.dying || six.foodsEaten >= SIX_FOODS;
}

// whether the 6s stays on its tile with the collector headed for the spot
function keepsPocketed(c: CollectorApi, spot: Tile): boolean {
  const six = c.game.healer(SIX);
  return six === undefined || sameTile(penanceStep(c, six.position, spot), six.position);
}

function wantedEgg(c: CollectorApi): boolean {
  const egg = c.heard;
  return egg === "red-egg" || egg === "green-egg";
}

// Eggs to convert wait south of the 6s, closer to the converter, and leave west once the healer player body blocks the
// 6s from following. Reds wait by the trap.
function* waitForRp(c: CollectorApi, released: () => boolean): ScriptSteps {
  if (released()) {
    return;
  }
  const south = !redsHeld(c) && keepsPocketed(c, SOUTH_OF_THE_POCKET) && !c.game.healerSpawnCanSee(SOUTH_OF_THE_POCKET);
  const wait = south ? SOUTH_OF_THE_POCKET : BY_THE_TRAP;
  if (!sameTile(c.me.position, wait)) {
    yield* c.send(c.clicks.walk(wait));
  }
  if (!south) {
    yield* c.waitUntil(released);
    return;
  }
  yield* c.waitUntil(() => sixDone(c) || c.time >= LATEST_POCKET - TICK / 2 || (arrived(c) && westBlocked(c)));
  yield* c.send(c.clicks.walk(WEST_OF_THE_POCKET));
}

function redsHeld(c: CollectorApi): boolean {
  return c.me.count("red-egg") > 0 || (c.me.bagEggs > 0 && c.heard === "red-egg");
}

function arrived(c: CollectorApi): boolean {
  return c.ticksToArrive() === 0;
}

// whether the 6s stays put however the collector walks west to the converter
function westBlocked(c: CollectorApi): boolean {
  const west = stepsTo(c.me.position, WEST_OF_THE_POCKET);
  return [...west, ...stepsTo(WEST_OF_THE_POCKET, AT_CONVERTER)].every((spot) => keepsPocketed(c, spot));
}

// the tiles of a walk, diagonal first
function stepsTo(from: Tile, to: Tile): Tile[] {
  const steps: Tile[] = [];
  let at = from;
  while (!sameTile(at, to)) {
    at = tile(at.x + Math.sign(to.x - at.x), at.y + Math.sign(to.y - at.y));
    steps.push(at);
  }
  return steps;
}

// converts the eggs held when no red came, loads the hopper and opens the launcher. Before the 36s picks, the way west goes
// along the row out of the spawn's sight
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
  // a healer lured onto the collector gets kept off the launcher by the ramp
  if (c.game.healers.some((healer) => !healer.dying && luredOntoRole(c, healer, "collector"))) {
    yield* c.walkTo(RAMP);
    yield* c.waitUntilTime(OPEN_LAUNCHER);
  }
  yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
}

// The first call's blues turn green while the second call's greens wait in the bag, then all greens turn red, since a
// red turns back to green. Without time for both rounds before the main capes, the greens go in one round with the
// blues left green.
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

// waits for the converter round under way to change the eggs held
function* converted(c: CollectorApi): ScriptSteps {
  const held = (egg: "blue-egg" | "green-egg" | "red-egg") => c.me.count(egg);
  const before = [held("blue-egg"), held("green-egg"), held("red-egg")].join();
  yield* c.waitUntil(() => [held("blue-egg"), held("green-egg"), held("red-egg")].join() !== before, CONVERT_TICKS);
}

function* shootOnPlan(c: CollectorApi): ScriptSteps {
  if (c.game.eggsLoaded("red") > 1) {
    yield* c.waitUntilTime(SPARE_SHOT);
    yield* c.shoot(WEST_LAUNCHER, "red", "healer");
  }
  yield* shootOnTimes(c, WEST_LAUNCHER, SHOTS);
}

function lateLureDue(c: CollectorApi): boolean {
  const spawn = unluredSpawn(c);
  return spawn !== undefined && c.time >= spawn - LATE_LURE_LEAD - TICK / 2;
}
