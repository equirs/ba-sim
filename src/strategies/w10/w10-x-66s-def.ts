import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { TICK } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { shootDuringStall, shootOnTimes, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, PERFECT_STOCK_CLICK } from "ba-sim/utils/defender";
import { hideFromHealerSpawn, lureHealerSpawn } from "ba-sim/utils/penance";
import {
  EAST_TRAP,
  NORTH_WEST_OF_TRAP,
  SOUTH_EAST_OF_TRAP,
  SOUTH_WEST_OF_TRAP,
  WEST_LAUNCHER,
  WEST_OF_TRAP,
} from "ba-sim/tiles";

const LOOP_ENTRY = tile(39, 41);
// 2 north of the loop's entry, under the healer player's 12s feeds
const TWELVE_FOOD = tile(39, 43);
const TWELVE = 2;
const TWELVE_FOODS = 4;
const TWELVE_FED_BY = 16.2;
const LOOP_EAST = tile(39, 40);
const LOOP_EAST_DROP = 21.0;
const LOOP_EAST_PICKUP = 27.0;
// 2 west of the poison vent, dropped before the call changes
const BY_THE_VENT = tile(43, 38);
// 3 south of the trap, out of the 36s's spawn sight
const UNDER_THE_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 3);
const TRAP_DROP = 37.8;
const TRAP_FOOD = 5;
// the farthest west that renders the stack on the trap food: out of the healer spawn's sight, and in it one south
const RENDER_EDGE = tile(31, 31);
const RENDER_LURE = tile(31, 32);
// the 48s follows the defender to the cannon from then
const EARLIEST_LEAVE = 49.2;
const FIRST_RESERVE = 5;
const MAIN_CALLED_BY = 43.8;
// in the healer spawn's sight beside the cannon, left by the main
const BY_THE_CANNON = tile(24, 32);
const LAST_LATE_LURE = 66.0;
// the logs nearer the trap on wave 10
const TEN_LOGS = tile(30, 46);
const SHOTS = [55.8, 58.8, 61.8];

/**
 * Wave 10 X 66s. Feeds the first runner south-west of the trap and lays a trail up x=39 that stacks the rest, which die
 * together on the trap food south-east of the trap around 51.0. Hides from the 36s and 42s, lures the 48s to the west
 * cannon and shoots 3 reds from 55.8. On a "no 36" call it hides from the 48s and lures the 54s like X 69s, and on "no
 * 42" it lures both the 48s and 54s, shooting through the stall then.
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
    yield* hideFromHealerSpawn(d, 36.0);
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.waitUntilTime(TRAP_DROP);
    yield* d.drop(1);
    yield* d.startWalking(SOUTH_EAST_OF_TRAP);
    const outOfSight = tile(SOUTH_EAST_OF_TRAP.x - 2, RENDER_EDGE.y);
    yield* d.dropOnArrival(TRAP_FOOD - 1, outOfSight);
    yield* d.waitUntilOn(outOfSight);
    yield* d.startWalking(RENDER_EDGE);
    yield* hideFromHealerSpawn(d, 42.0);
    // a teammate who sees the spawn calls a missing 36s or 42s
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
    // a runner that left the stack still has to die
    yield* killLeftoverRunners(d, { logs: TEN_LOGS, trapFood: WEST_OF_TRAP });
    yield* shootLeftovers(d, WEST_SIDE_CANNON);
  },
});

// stocks, feeds the first runner south-west of the trap and lays the trail along x=39 the others stack up on
function* layTrail(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(PERFECT_STOCK_CLICK);
  yield* d.stock();
  yield* d.startWalking(SOUTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, LOOP_ENTRY);
  // lands before the runners' second movement
  yield* d.dropOnArrival(1);
  yield* d.waitUntil(() => (d.game.healer(TWELVE)?.foodsEaten ?? 0) >= TWELVE_FOODS || d.time >= TWELVE_FED_BY - TICK);
  yield* d.startWalking(TWELVE_FOOD);
  yield* d.dropOnArrival(2, LOOP_EAST);
  yield* d.waitUntilTime(LOOP_EAST_DROP);
  yield* d.drop(1);
  yield* d.waitUntilTime(LOOP_EAST_PICKUP);
  const food = yield* d.hearCall();
  if (d.game.groundAt(LOOP_EAST).some(({ kind }) => kind === food)) {
    yield* d.take(LOOP_EAST, food);
  }
  yield* d.startWalking(BY_THE_VENT);
  yield* d.dropOnArrival(1, UNDER_THE_TRAP);
  yield* d.waitUntilOn(UNDER_THE_TRAP);
}

// lures the 48s from the render edge, leaving for the cannon at 49.2 so it follows there
function* lureFortyEight(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => d.game.healersOut > FIRST_RESERVE || d.time >= 42.6);
  yield* d.walkTo(RENDER_LURE);
  yield* lureHealerSpawn(d, 48.0);
  yield* d.waitUntilTime(EARLIEST_LEAVE);
}

// with no 42s, lures the 48s from the render edge and the 54s from beside the cannon, where the 48s follows
function* lureFortyEightAndFiftyFour(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(RENDER_LURE);
  yield* lureHealerSpawn(d, 48.0);
  yield* d.waitUntilTime(EARLIEST_LEAVE);
  yield* d.walkTo(BY_THE_CANNON);
  yield* lureHealerSpawn(d, 54.0);
  // with no 54s either, the 48s would spray the defender waiting here, so it goes to the launcher and the collector
  // lures the 60s
}

// lures the 54s, and a 60s if one is still to come
function* lureLastSpawns(d: DefenderApi): ScriptSteps {
  yield* lureHealerSpawn(d, 54.0);
  if (d.game.healersOut < d.game.healersTotal) {
    yield* lureHealerSpawn(d, 60.0);
    yield* d.waitUntil(() => d.game.healersOut === d.game.healersTotal || d.time >= LAST_LATE_LURE);
  }
}

// with the first reserve late, hides from the 48s and lures the 54s and any 60s from the render edge, like X 69s
function* lureFiftyFour(d: DefenderApi): ScriptSteps {
  yield* hideFromHealerSpawn(d, 48.0);
  yield* d.waitUntilTime(49.8);
  yield* d.walkTo(tile(RENDER_EDGE.x - 1, RENDER_EDGE.y + 1));
  yield* lureLastSpawns(d);
}
