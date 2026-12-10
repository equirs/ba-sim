import { chebyshev, sameTile, teammateScript, TICK, tile, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import {
  convertToRed,
  heardEgg,
  loadReds,
  penanceStep,
  shootDuringStall,
  shootOnTimes,
  sixtySixReservesBehind,
  spawnHideDue,
  takeEggs,
} from "ba-sim/strats";
import { WEST_HOPPER, WEST_LAUNCHER } from "ba-sim/tiles";

const SIX = 1;
// in the spawn's sight, so the 6s picks the collector, then 2 south out of it after the spawn (user)
const IN_SPAWN_SIGHT = tile(39, 32);
const OUT_OF_SIGHT = tile(39, 30);
const SIX_SPAWN = 6.0;
const SPELL_RANGE = 10;
const CAST_BY = 12.0;
const SPIKES = "Get-Spikes";
// the 6s this close sends the collector to the east mushroom, then back past it to the far south-west one (recording)
const EAST_MUSHROOM = tile(49, 32);
const LEAVE_EAST = 4;
const LEAVE_EAST_BY = 16.2;
const SOUTH_EAST_STEP = tile(49, 31);
const SOUTH_WEST_MUSHROOM = tile(40, 20);
const LEAVE_SOUTH_WEST = 3;
const LEAVE_SOUTH_WEST_BY = 21.0;
// east around the poison pool, which pockets the 6s on its north-west side, then north by the trap's eggs, out of the
// healer spawn's sight (recording)
const AROUND_THE_POOL = tile(45, 24);
const BY_THE_TRAP = tile(43, 31);
// the 6s's foods once the healer player rps it in the second call
const SIX_FOODS = 4;
const LATEST_POCKET = 37.2;
const CALL_CHANGE = 30.6;
const THIRTY_SIX_SPAWN = 36.0;
const THIRTY_SIX_PICKED = 36.6;
const EGGS_EACH = 2;
// the ramp, which the 6s following the collector can't stand beside (recording)
const RAMP = tile(21, 31);
const OPEN_LAUNCHER = 46.8;
// a second red is a spare, shot before the main's stall (user)
const SPARE_SHOT = 49.8;
const SHOTS = [52.8, 55.8, 58.8, 61.8];

/**
 * Wave 10 X 66s. Lures the 6s down x=39 and casts at it, then red clicks the mushrooms to bring it east and back without
 * a spray, pocketing it north-west of the poison pool. Keeps it there for the healer player's rp, taking the trap's
 * reds, or greens to convert when no red is called. Loads the west hopper, then shoots on the team's times (user).
 */
export default teammateScript({
  id: "w10-x-66s-coll",
  name: "W10 X 66s coll",
  role: "collector",
  waves: [10],
  *run(c) {
    c.keepCalling();
    yield* c.send(c.clicks.walk(IN_SPAWN_SIGHT));
    yield* c.waitUntilTime(SIX_SPAWN);
    yield* c.send(c.clicks.walk(OUT_OF_SIGHT));
    yield* redXSix(c);
    yield* pocketSix(c);
    yield* loadTheCannon(c);
    if (sixtySixReservesBehind(c)) {
      yield* shootDuringStall(c, WEST_LAUNCHER);
      return;
    }
    if (c.game.eggsLoaded("red") > 1) {
      yield* c.waitUntilTime(SPARE_SHOT);
      yield* c.shoot(WEST_LAUNCHER, "red", "healer");
    }
    yield* shootOnTimes(c, WEST_LAUNCHER, SHOTS);
  },
});

function sixWithin(c: PlayerApi, reach: number): boolean {
  const six = c.game.healer(SIX);
  return six !== undefined && chebyshev(six.position, c.me.position) <= reach;
}

// casts at the 6s once in range, then red clicks mushrooms past it, so it can't spray the collector (user)
function* redXSix(c: PlayerApi): ScriptSteps {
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

// Takes eggs on tiles that keep the 6s pocketed until the healer player comes for its rp (user). The first call's eggs
// go in whatever their color: blues for a blue then green call, which convert to green, then all greens to red. The
// second call's go in when red or green.
function* pocketSix(c: PlayerApi): ScriptSteps {
  const released = () => rpReached(c) || c.time >= LATEST_POCKET - TICK / 2;
  // the 36s mustn't see the collector, so the main lures it (user)
  const hiding = () => spawnHideDue(c, THIRTY_SIX_SPAWN, BY_THE_TRAP);
  const allowed = (spot: Tile) => keepsPocketed(c, spot);
  yield* takeEggs(c, EGGS_EACH, () => released() || hiding() || c.time >= CALL_CHANGE - 2 * TICK, allowed);
  if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
  }
  yield* c.waitUntil(() => released() || c.time >= CALL_CHANGE + TICK);
  if (wantedEgg(c)) {
    yield* takeEggs(c, c.me.bagEggs + EGGS_EACH, () => released() || hiding(), allowed);
  }
  if (!released() && !sameTile(c.me.position, BY_THE_TRAP)) {
    yield* c.send(c.clicks.walk(BY_THE_TRAP));
  }
  yield* c.waitUntil(released);
}

function wantedEgg(c: PlayerApi): boolean {
  const egg = heardEgg(c);
  return egg === "red-egg" || egg === "green-egg";
}

// whether the healer player is beside the 6s, or it needs no rp
function rpReached(c: PlayerApi): boolean {
  const six = c.game.healer(SIX);
  if (six === undefined || six.dying || six.foodsEaten >= SIX_FOODS) {
    return true;
  }
  return c.game.players("healer").some(({ position }) => chebyshev(position, six.position) <= 1);
}

// whether the 6s stays on its tile with the collector headed for the spot
function keepsPocketed(c: PlayerApi, spot: Tile): boolean {
  const six = c.game.healer(SIX);
  return six === undefined || sameTile(penanceStep(c, six.position, spot), six.position);
}

function* convertOnce(c: PlayerApi): ScriptSteps {
  const blues = c.me.count("blue-egg");
  yield* c.send(c.clicks.convertEggs());
  yield* c.waitUntil(() => c.me.count("blue-egg") < blues);
}

// converts the eggs held when no red came, loads the hopper and opens the launcher from the ramp. Before the 36s picks, the way
// west goes along the row out of the spawn's sight
function* loadTheCannon(c: PlayerApi): ScriptSteps {
  if (c.time < THIRTY_SIX_PICKED - TICK / 2 && c.me.position.y > BY_THE_TRAP.y) {
    yield* c.walkTo(tile(c.me.position.x, BY_THE_TRAP.y));
  }
  const reds = c.me.count("red-egg") > 0 || (c.me.bagEggs > 0 && heardEgg(c) === "red-egg");
  // the first call's blues turn green while the second call's greens wait in the bag, since a red turns back to green
  if (!reds && c.me.count("blue-egg") > 0) {
    yield* convertOnce(c);
  }
  if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
    yield* c.wait();
  }
  if (!reds) {
    yield* convertToRed(c);
  }
  yield* loadReds(c, WEST_HOPPER);
  yield* c.walkTo(RAMP);
  yield* c.waitUntilTime(OPEN_LAUNCHER);
  yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
}
