import { defenderScript, tile, type DefenderApi, type Direction, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK, typedTime, waveTick } from "ba-sim/utils/basics";
import { waitForChattedEgg } from "ba-sim/utils/calls";
import { fireWhenReady } from "ba-sim/utils/cannon";
import { killLeftoverRunners } from "ba-sim/utils/defender";
import { earliesRedsUntilCannon } from "ba-sim/presets";
import {
  EAST_LOGS,
  EAST_TRAP,
  HEALER_SPAWN,
  HENKE_MAINSTACK,
  NORTH_EAST_OF_TRAP,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  SOUTH_WEST_OF_TRAP,
  WEST_LAUNCHER,
  WEST_OF_RUNNER_SPAWN,
  WEST_OF_TRAP,
} from "ba-sim/tiles";

/** Method depends on egg call, see below */
export default defenderScript({
  id: "w3-earlies-def",
  name: "Earlies def",
  role: "defender",
  waves: [3],
  formats: ["DuoAtt"],
  bonesKit: true,
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    const methods = { "red-egg": westCannonRed, "green-egg": convertedReds, "blue-egg": blueMainstack };
    yield* methods[yield* waitForChattedEgg(d)](d);
  },
});

const RED_SHOTS = [30.0, 36.0];

function* westCannonRed(d: DefenderApi): ScriptSteps {
  yield* earliesRedsUntilCannon(d);
  for (const shot of RED_SHOTS) {
    yield* d.waitUntilTime(shot);
    yield* fireWhenReady(d, "red", "runner");
  }
}

const BUMP_EAST_6S = tile(37, 45);
const GREEN_SHOT = 36.0;
const LATE_SHOT_TICKS = 3;

// 3n of trap, bad trail, Shir ms, bump an e 6s before logs. shoot 36s runner with coll, using converted reds
function* convertedReds(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntilTime(7.8);
  yield* d.dropAndWalk(3, SHIR_MAINSTACK, yield* d.hearCall());
  yield* d.waitUntilTime(9.6);
  yield* d.drop(1, d.badFood);
  yield* d.waitUntilTime(10.8);
  // coll blocks a w 6s runner, so it counts as e
  const moved = yield* d.firstMovementOf(1);
  if (moved === "east") {
    yield* d.dropAndWalk(3, BUMP_EAST_6S, yield* d.hearCall());
    yield* d.waitUntilTime(13.8);
  } else {
    yield* d.drop(3, yield* d.hearCall());
    yield* d.wait();
  }
  yield* d.take(EAST_LOGS, "logs");
  if (moved === "south") {
    yield* southFirst(d);
  } else {
    yield* pickRepair(yield* d.firstMovementOf(2))(d);
  }
  yield* d.waitUntilTime(GREEN_SHOT);
  // if the repair is late, a shot a tick or two after 36.0 still hits the 36s runner
  yield* d.waitUntil(() => d.me.launcherOpen, LATE_SHOT_TICKS);
  yield* fireWhenReady(d, "red", "runner");
  // e.g. 36s runner lives if no eggs got converted
  yield* killLeftoverRunners(d);
}

const SOUTH_WEST_OF_HEALER_SPAWN = tile(HEALER_SPAWN.x - 2, HEALER_SPAWN.y - 2);

// First runner s: after logs, head toward the healer spawn and react to the second. If it's w, repair from the west. If
// e or s, drop 1 good food 2sw of healer spawn to keep it off the trap until the 36s spawn.
function* southFirst(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(13.8);
  yield* d.startWalking(tile(40, 39));
  if ((yield* d.firstMovementOf(2)) === "west") {
    yield* repairFromWest(d);
    return;
  }
  yield* d.startWalking(SOUTH_WEST_OF_HEALER_SPAWN);
  yield* d.waitUntilOn(SOUTH_WEST_OF_HEALER_SPAWN);
  yield* d.waitUntilTime(17.4);
  yield* d.dropAndWalk(1, WEST_OF_TRAP, yield* d.hearCall());
  yield* repairThenLauncher(d, false);
}

const NORTH_OF_TRAP_EDGE = tile(44, 36);

// second runner e or w: wait north of the trap, then repair from the west
function* repairFromWest(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(16.8);
  yield* d.startWalking(NORTH_OF_TRAP_EDGE);
  yield* d.waitUntilTime(21.0);
  yield* d.startWalking(WEST_OF_TRAP);
  yield* repairThenLauncher(d, true);
}

const WEST_CANNON_TILE = tile(WEST_LAUNCHER.x, WEST_LAUNCHER.y - 1);

// repair as soon as the trap loses a charge, then go to the west launcher
function* repairThenLauncher(d: DefenderApi, jogreBones: boolean): ScriptSteps {
  yield* d.waitUntil(() => d.game.traps.east.needsRepair, Infinity);
  yield* d.repair();
  // without the items, just run there and shoot a tick late
  if (!jogreBones || d.me.count("jogre-bones") === 0) {
    yield* openWestLauncher(d);
    return;
  }
  // burning bones steps you 1w along y = 36, saves a tick to the launcher
  yield* d.startWalking(WEST_CANNON_TILE);
  yield* d.wait();
  yield* d.send(...d.clicks.use("kebbit-claws", "black-dhide-vambraces"));
  yield* d.wait();
  yield* d.send(...d.clicks.use("jogre-bones", "tinderbox"));
  yield* d.wait();
  yield* openWestLauncher(d);
}

// ticks from arriving until the launcher is open
const LAUNCHER_OPENS_TICKS = 2;

// if you'll get there too late for 36.0, call when you can shoot, e.g. "36.6"
function* openWestLauncher(d: DefenderApi): ScriptSteps {
  yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
  const shot = d.tick + d.ticksToArrive() + LAUNCHER_OPENS_TICKS;
  if (shot > waveTick(GREEN_SHOT)) {
    d.chat(typedTime(shot));
  }
}

// first runner e or blocked w
function pickRepair(second: Direction | null): (d: DefenderApi) => ScriptSteps {
  return second === "south" ? repairFromNorth : repairFromWest;
}

// e s: 1 good food ne of trap, then repair from the north
function* repairFromNorth(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(16.8);
  yield* d.startWalking(NORTH_EAST_OF_TRAP);
  yield* d.waitUntilTime(22.2);
  yield* d.dropAndWalk(1, NORTH_OF_TRAP, yield* d.hearCall());
  yield* repairThenLauncher(d, true);
}

// blue: lure tile, 12s block, then trap food times
const BLUE_LURE = tile(40, 38);
const SOUTH_SIXES_ARRIVES = 11.4;
const BLOCK_ENDS = 15.6;
const WEST_BLOCK_ENDS = 16.8;
const NORTH_EAST_DROP = 22.2;
const BLUE_TO_TRAP = 27.0;
const BLUE_LAST_DROP = 31.8;

function* blueMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(2, BLUE_LURE);
  yield* d.dropOnArrival(1, null);
  // s 6s runner ends its movement on Henke ms at 11.4, get there right on time and not before
  if ((yield* d.firstMovementOf(1)) === "south") {
    const run = Math.ceil(chebyshev(HENKE_MAINSTACK, d.me.position) / 2);
    yield* d.waitUntilTime(SOUTH_SIXES_ARRIVES - run * TICK);
  }
  yield* d.startWalking(HENKE_MAINSTACK);
  yield* d.dropOnArrival(2);
  yield* d.startWalking(WEST_OF_RUNNER_SPAWN);
  // must block the whole movement if 12s runner is w
  const blockEnds = (yield* d.firstMovementOf(2)) === "west" ? WEST_BLOCK_ENDS : BLOCK_ENDS;
  yield* d.waitUntilTime(blockEnds);
  yield* d.startWalking(BLUE_LURE);
  // relure once the first one is eaten and the 6s runner heads for trap food
  yield* d.waitUntil(() => {
    const target = d.game.runner(1)?.target?.tile;
    const lureEaten = !d.game.groundAt(BLUE_LURE).some(({ kind }) => kind === d.heard);
    return lureEaten && target !== undefined && chebyshev(target, EAST_TRAP) <= 1;
  }, Infinity);
  yield* d.drop(1, yield* d.hearCall());
  yield* d.startWalking(NORTH_EAST_OF_TRAP);
  yield* d.waitUntilTime(NORTH_EAST_DROP);
  yield* d.drop(1, yield* d.hearCall());
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntilTime(BLUE_TO_TRAP);
  yield* d.startWalking(SOUTH_WEST_OF_TRAP);
  yield* d.waitUntilTime(BLUE_LAST_DROP);
  yield* d.dropAndWalk(1, tile(SOUTH_WEST_OF_TRAP.x, SOUTH_WEST_OF_TRAP.y - 1), yield* d.hearCall());
}
