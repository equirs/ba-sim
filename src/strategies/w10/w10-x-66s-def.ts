import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { TICK } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { shootDuringStall, shootOnTimes, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, PERFECT_STOCK_CLICK } from "ba-sim/utils/defender";
import { checkHiddenAtSpawn, checkSeenAtSpawn } from "ba-sim/utils/penance";
import {
  EAST_TRAP,
  NORTH_WEST_OF_TRAP,
  SOUTH_EAST_OF_TRAP,
  SOUTH_WEST_OF_TRAP,
  WEST_LAUNCHER,
  WEST_OF_TRAP,
} from "ba-sim/tiles";
import { CANNON_LURE, EAST_LOGS, RENDER_EDGE } from "ba-sim/tiles/w10";
const TRAP_DROP = 37.8;
const TRAP_FOOD = 5;
const MAIN_CALLED_BY = 43.8;
const SHOTS = [55.8, 58.8, 61.8];

/**
 * Kill the first runner sw of trap, trail up x=39 to stack the rest, multi se of trap around 51.0.
 * Hide from the 36s and 42s, lure the 48s to the west cannon, shoot 3 reds from 55.8.
 * "no 36": hide from the 48s and lure the 54s, like X 69s. "no 42": lure both the 48s and 54s, shoot through the stall.
 */
export default defenderScript({
  id: "w10-x-66s-def",
  name: "X 66s def",
  role: "defender",
  waves: [10],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* layTrail(d);
    yield* checkHiddenAtSpawn(d, 36.0);
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.waitUntilTime(TRAP_DROP);
    yield* d.drop(1);
    yield* d.startWalking(SOUTH_EAST_OF_TRAP);
    const outOfSight = tile(SOUTH_EAST_OF_TRAP.x - 2, RENDER_EDGE.y);
    yield* d.dropOnArrival(TRAP_FOOD - 1, outOfSight);
    yield* d.waitUntilOn(outOfSight);
    yield* d.startWalking(RENDER_EDGE);
    yield* checkHiddenAtSpawn(d, 42.0);
    // a teammate who can see the spawn calls it if the 36s or 42s is missing
    const noFortyTwo = () => heardChat(d, "no 42");
    yield* d.waitUntil(() => noFortyTwo() || d.time >= MAIN_CALLED_BY - TICK / 2);
    const noThirtySix = heardChat(d, "no 36");
    const late = noThirtySix || noFortyTwo();
    if (noThirtySix) {
      yield* lureFiftyFour(d);
    } else if (noFortyTwo()) {
      yield* lureFortyEightAndFiftyFour(d);
    } else {
      yield* lureFortyEight(d);
    }
    yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
    yield* late ? shootDuringStall(d, WEST_LAUNCHER) : shootOnTimes(d, WEST_LAUNCHER, SHOTS);
    // kill any runner that left the stack
    yield* killLeftoverRunners(d, { logs: EAST_LOGS, trapFood: WEST_OF_TRAP });
    yield* shootLeftovers(d, WEST_SIDE_CANNON);
  },
});

const AUTO_MULTI_FIRST = tile(39, 41);
// 2n of the auto multi's first food, under healer's feeds on the 12s
const TWELVE_FOOD = tile(39, 43);
const TWELVE = 2;
const TWELVE_FOODS = 4;
const TWELVE_FED_BY = 16.2;
const AUTO_MULTI_EAST = tile(39, 40);
const AUTO_MULTI_EAST_DROP = 21.0;
const AUTO_MULTI_EAST_PICKUP = 27.0;
// 2w of the poison vent, drop before the call changes
const BY_THE_VENT = tile(43, 38);
// 3s of trap, out of the 36s's los
const UNDER_THE_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 3);

function* layTrail(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(PERFECT_STOCK_CLICK);
  yield* d.stock();
  yield* d.startWalking(SOUTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, AUTO_MULTI_FIRST);
  // must land before the runners' second movement
  yield* d.dropOnArrival(1);
  yield* d.waitUntil(() => (d.game.healer(TWELVE)?.foodsEaten ?? 0) >= TWELVE_FOODS || d.time >= TWELVE_FED_BY - TICK);
  yield* d.startWalking(TWELVE_FOOD);
  yield* d.dropOnArrival(2, AUTO_MULTI_EAST);
  yield* d.waitUntilTime(AUTO_MULTI_EAST_DROP);
  yield* d.drop(1);
  yield* d.waitUntilTime(AUTO_MULTI_EAST_PICKUP);
  const food = yield* d.hearCall();
  if (d.game.groundAt(AUTO_MULTI_EAST).some(({ kind }) => kind === food)) {
    yield* d.take(AUTO_MULTI_EAST, food);
  }
  yield* d.startWalking(BY_THE_VENT);
  yield* d.dropOnArrival(1, UNDER_THE_TRAP);
  yield* d.waitUntilOn(UNDER_THE_TRAP);
}

// 1n of the render edge, in healer spawn los
const RENDER_LURE = tile(RENDER_EDGE.x, RENDER_EDGE.y + 1);
// leave now so the 48s follows you to the cannon
const EARLIEST_LEAVE = 49.2;
const FIRST_RESERVE = 5;

// lure the 48s from the render edge, leave for the cannon at 49.2 so it follows
function* lureFortyEight(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => d.game.healersOut > FIRST_RESERVE || d.time >= 42.6);
  yield* d.walkTo(RENDER_LURE);
  yield* checkSeenAtSpawn(d, 48.0);
  yield* d.waitUntilTime(EARLIEST_LEAVE);
}

// no 42s: lure the 48s from the render edge, then the 54s from beside the cannon
function* lureFortyEightAndFiftyFour(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(RENDER_LURE);
  yield* checkSeenAtSpawn(d, 48.0);
  yield* d.waitUntilTime(EARLIEST_LEAVE);
  yield* d.walkTo(CANNON_LURE);
  yield* checkSeenAtSpawn(d, 54.0);
  // if there's no 54s either, the 48s would spray you while you wait, so go to the launcher and let coll lure the 60s
}

// first reserve is late: hide from the 48s, lure the 54s and any 60s from the render edge, like X 69s
function* lureFiftyFour(d: DefenderApi): ScriptSteps {
  yield* checkHiddenAtSpawn(d, 48.0);
  yield* d.waitUntilTime(49.8);
  yield* d.walkTo(tile(RENDER_EDGE.x - 1, RENDER_EDGE.y + 1));
  yield* lureLastSpawns(d);
}

const LAST_LATE_LURE = 66.0;

// lure the 54s, and a 60s if there's one left
function* lureLastSpawns(d: DefenderApi): ScriptSteps {
  yield* checkSeenAtSpawn(d, 54.0);
  if (d.game.healersOut < d.game.healersTotal) {
    yield* checkSeenAtSpawn(d, 60.0);
    yield* d.waitUntil(() => d.game.healersOut === d.game.healersTotal || d.time >= LAST_LATE_LURE);
  }
}
