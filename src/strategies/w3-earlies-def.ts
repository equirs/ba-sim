import { defenderScript, tile, type DefenderApi, type Direction, type ScriptSteps } from "ba-sim";
import { fireWhenReady, waitForChattedEgg } from "ba-sim/strats";
import {
  EAST_LOGS,
  EAST_TRAP,
  HAMMER_SPAWN,
  HEALER_SPAWN,
  HENKE_MAINSTACK,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  WEST_LAUNCHER,
  WEST_OF_RUNNER_SPAWN,
} from "ba-sim/tiles";

// along the west of the east platform, out of the 6s healer's sight
const HIDE_FROM_THE_6S = tile(37, 29);
const LEAVE_HIDING = tile(37, 33);
const NORTH_OF_HAMMER = tile(HAMMER_SPAWN.x, HAMMER_SPAWN.y + 2);
const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
const NORTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 1);
const SOUTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y - 1);
const SOUTH_OF_CANNON_PLATFORM = tile(36, 29);
const WEST_CANNON_TILE = tile(WEST_LAUNCHER.x, WEST_LAUNCHER.y - 1);
const RED_SHOTS = [30.0, 36.0];

// blue, from the user's recording: a lure tile, the 12s block, and the trap food times
const BLUE_LURE = tile(40, 38);
const SOUTH_SIXES_ARRIVES = 11.4;
const TICK = 0.6;
const BLOCK_ENDS = 15.6;
const WEST_BLOCK_ENDS = 16.8;
const NORTH_EAST_DROP = 22.2;
const BLUE_TO_TRAP = 27.0;
const BLUE_LAST_DROP = 31.8;

// green, from the user's recordings
const BUMP_EAST_6S = tile(37, 45);
const NORTH_OF_TRAP_EDGE = tile(44, 36);
const SOUTH_WEST_OF_HEALER_SPAWN = tile(HEALER_SPAWN.x - 2, HEALER_SPAWN.y - 2);
const GREEN_SHOT = 36.0;
const LATE_SHOT_TICKS = 3;

// good food only, then to the west cannon to shoot runners with the collector at 30.0 and 36.0
function* westCannonRed(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(HIDE_FROM_THE_6S);
  yield* d.waitUntilTime(6.0);
  yield* d.startWalking(LEAVE_HIDING);
  yield* d.waitUntilTime(7.2);
  yield* d.startWalking(NORTH_OF_HAMMER);
  yield* d.dropOnArrival(3, NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, WEST_OF_TRAP);
  yield* d.dropOnArrival(1);
  yield* d.walkTo(SOUTH_OF_CANNON_PLATFORM);
  yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
  for (const shot of RED_SHOTS) {
    yield* d.waitUntilTime(shot);
    yield* fireWhenReady(d, "red", "runner");
  }
}

// trap food, a lure on the way to Henke's mainstack, a 12s block, the lure again, then trap food on both calls
function* blueMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(2, BLUE_LURE);
  yield* d.dropOnArrival(1, null);
  // a south 6s runner's movement ends on Henke's mainstack at 11.4, so the defender arrives then and not before (user)
  if ((yield* d.firstMovementOf(1)) === "south") {
    const run = Math.ceil(
      Math.max(Math.abs(HENKE_MAINSTACK.x - d.me.position.x), Math.abs(HENKE_MAINSTACK.y - d.me.position.y)) / 2,
    );
    yield* d.waitUntilTime(SOUTH_SIXES_ARRIVES - run * TICK);
  }
  yield* d.startWalking(HENKE_MAINSTACK);
  yield* d.dropOnArrival(2);
  yield* d.send(d.clicks.walk(WEST_OF_RUNNER_SPAWN));
  // a west 12s runner needs the whole movement blocked (user)
  const blockEnds = (yield* d.firstMovementOf(2)) === "west" ? WEST_BLOCK_ENDS : BLOCK_ENDS;
  yield* d.waitUntilTime(blockEnds);
  yield* d.send(d.clicks.walk(BLUE_LURE));
  // again once the first lure is eaten and the 6s runner heads for the trap food
  yield* d.waitUntil(() => {
    const target = d.game.runner(1)?.target?.tile;
    const lureEaten = !d.game.groundAt(BLUE_LURE).some(({ kind }) => kind === d.heard);
    return (
      lureEaten &&
      target !== undefined &&
      Math.max(Math.abs(target.x - EAST_TRAP.x), Math.abs(target.y - EAST_TRAP.y)) <= 1
    );
  }, Infinity);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()));
  yield* d.send(d.clicks.walk(NORTH_EAST_OF_TRAP));
  yield* d.waitUntilTime(NORTH_EAST_DROP);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()));
  yield* d.send(d.clicks.walk(NORTH_OF_TRAP));
  yield* d.waitUntilTime(BLUE_TO_TRAP);
  yield* d.send(d.clicks.walk(SOUTH_WEST_OF_TRAP));
  yield* d.waitUntilTime(BLUE_LAST_DROP);
  yield* d.send(
    ...d.clicks.drop(yield* d.hearCall()),
    d.clicks.walk(tile(SOUTH_WEST_OF_TRAP.x, SOUTH_WEST_OF_TRAP.y - 1)),
  );
}

// repairs once the trap loses a charge, then heads for the west launcher
function* repairThenLauncher(d: DefenderApi, jogreBones: boolean): ScriptSteps {
  yield* d.waitUntil(() => d.game.traps.east.needsRepair, Infinity);
  yield* d.send(d.clicks.repair());
  yield* d.waitUntil(() => d.me.idle && !d.game.traps.east.needsRepair);
  // a defender without the items runs straight there and shoots a tick late
  if (!jogreBones || d.me.count("jogre-bones") === 0) {
    yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
    return;
  }
  // the burn steps a tile west along y = 36, a tick sooner to the launcher (user's recordings)
  yield* d.send(d.clicks.walk(WEST_CANNON_TILE));
  yield* d.wait();
  yield* d.send(...d.clicks.use("kebbit-claws", "black-dhide-vambraces"));
  yield* d.wait();
  yield* d.send(...d.clicks.use("jogre-bones", "tinderbox"));
  yield* d.wait();
  yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
}

// second runner east or west: north of the trap's edge, then repair from the west
function* repairFromWest(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(16.8);
  yield* d.send(d.clicks.walk(NORTH_OF_TRAP_EDGE));
  yield* d.waitUntilTime(21.0);
  yield* d.send(d.clicks.walk(WEST_OF_TRAP));
  yield* repairThenLauncher(d, true);
}

// e s: one good food north-east of the trap, then repair from the north
function* repairFromNorth(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(16.8);
  yield* d.send(d.clicks.walk(NORTH_EAST_OF_TRAP));
  yield* d.waitUntilTime(22.2);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(NORTH_OF_TRAP));
  yield* repairThenLauncher(d, true);
}

// first runner south: toward the healer spawn after logs, then by the second runner: west repairs from the west, east
// or south gets one good food 2 south-west of the healer spawn, which keeps it off the trap until the 36s spawn
function* southFirst(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(13.8);
  yield* d.send(d.clicks.walk(tile(40, 39)));
  if ((yield* d.firstMovementOf(2)) === "west") {
    yield* repairFromWest(d);
    return;
  }
  yield* d.send(d.clicks.walk(SOUTH_WEST_OF_HEALER_SPAWN));
  yield* d.waitUntilOn(SOUTH_WEST_OF_HEALER_SPAWN);
  yield* d.waitUntilTime(17.4);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(WEST_OF_TRAP));
  yield* repairThenLauncher(d, false);
}

// the first runner went east, or west and was blocked
function pickRepair(second: Direction | null): (d: DefenderApi) => ScriptSteps {
  return second === "south" ? repairFromNorth : repairFromWest;
}

// 3 north of the trap, a bad food trail and Shir's mainstack; an east 6s gets bumped before logs. The defender and
// collector shoot the 36s runner with converted reds.
function* convertedReds(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntilTime(7.8);
  yield* d.send(...d.clicks.drop(yield* d.hearCall(), 3), d.clicks.walk(SHIR_MAINSTACK));
  yield* d.waitUntilTime(9.6);
  yield* d.send(...d.clicks.drop(d.badFood));
  yield* d.waitUntilTime(10.8);
  // the collector blocks a west 6s runner, which then counts as an east one (user)
  const moved = yield* d.firstMovementOf(1);
  if (moved === "east") {
    yield* d.send(...d.clicks.drop(yield* d.hearCall(), 3), d.clicks.walk(BUMP_EAST_6S));
    yield* d.waitUntilTime(13.8);
  } else {
    yield* d.send(...d.clicks.drop(yield* d.hearCall(), 3));
    yield* d.wait();
  }
  yield* d.take(EAST_LOGS, "logs");
  if (moved === "south") {
    yield* southFirst(d);
  } else {
    yield* pickRepair(yield* d.firstMovementOf(2))(d);
  }
  yield* d.waitUntilTime(GREEN_SHOT);
  // a late repair opens the launcher a tick or two after 36.0, which still shoots the 36s runner
  yield* d.waitUntil(() => d.me.launcherOpen, LATE_SHOT_TICKS);
  yield* fireWhenReady(d, "red", "runner");
}

/**
 * Red hides from the 6s healer, drops good food 2 north of the hammer and by the trap, then shoots runners from the
 * west cannon at 30.0 and 36.0. Blue drops trap food, a lure and Henke's mainstack, blocks the 12s runner, drops the
 * lure again, then trap food on both calls. Green drops 3 north of the trap, a trail and Shir's mainstack, takes logs,
 * repairs by the runners' first movements, and shoots the 36s runner with a converted red. East-first repairs use the
 * jogre bones step, if the defender brings the items, to reach the launcher a tick sooner.
 */
export default defenderScript({
  id: "w3-earlies-def",
  name: "W3 earlies def",
  role: "defender",
  waves: [3],
  bonesKit: true,
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    const methods = { "red-egg": westCannonRed, "green-egg": convertedReds, "blue-egg": blueMainstack };
    yield* methods[yield* waitForChattedEgg(d)](d);
  },
});
