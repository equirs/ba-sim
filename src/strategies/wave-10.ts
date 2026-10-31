import { EAST_TRAP } from "../sim/arena-layout";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { RunnerView } from "../sim/scripting/game-view";
import type { ScriptSteps } from "../sim/scripting/script";
import { defenderScript } from "../sim/scripting/script-info";
import { sameTile, tile, type Tile } from "../sim/tile";
import { hideFromHealerSpawn, lureHealerSpawn } from "./healers";
import { PERFECT_STOCK_CLICK } from "./mid-start";

const NORTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1);
const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
const SOUTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y - 1);
// the loop the runners stack up in, eating back and forth between its west and east food
const LOOP_ENTRY = tile(39, 41);
const LOOP_WEST = tile(36, 43);
const LOOP_SOUTH = tile(40, 45);
const LOOP_EAST = tile(39, 40);
const TRAP_FOOD = 5;
// out of sight of the 12s healer spawn
const HIDING_TILE = tile(45, 37);
const WEST_CANNON = tile(21, 33);

/**
 * The Tordont reg 10 strat. Food north-west of the trap kills the first runner, and food in a loop west of the trap
 * stacks up the other five. Once the loop runs out they all walk to the food south of the trap and die together at
 * 63.0, while the defender lures the 60s healer to the west cannon.
 */
export const tordontRegTen = defenderScript({
  id: "w10-tordont-reg",
  name: "Tordont reg",
  role: "defender",
  waves: [10],
  params: {},
  create() {
    // the farthest west that still renders the stack on the trap food, in sight of the healer spawn
    const renderEdge = tile(SOUTH_OF_TRAP.x - 15, SOUTH_OF_TRAP.y);
    return function* (d) {
      yield* stackInLoop(d, LOOP_WEST);
      yield* d.dropCallOnArrival(2, () => LOOP_EAST);
      yield* d.waitUntil(() => d.ticksToArrive() === 0);
      // the stack must head for the loop's west food first
      yield* d.waitUntil(() => d.game.runners.some((runner) => targets(runner, LOOP_WEST)));
      yield* d.dropAndWalk(d.call, 1, SOUTH_OF_TRAP);
      // after the stack heads for the last loop food, and before it searches again
      yield* d.waitUntilTime(50.4);
      yield* d.dropAndWalk(d.call, TRAP_FOOD, renderEdge);
      yield* lureHealerSpawn(d, 60.0);
      yield* waitForMultikill(d);
      yield* d.walkTo(WEST_CANNON);
    };
  },
});

/**
 * The Tordont dbl 10 strat, for when the healer double overstocks. It stacks the runners like the reg strat, but
 * leaves the loop early so the stack dies together at 49.8 on food south-east of the trap. The defender hides from
 * the 12s, 42s and 48s healers and lures the 54s healer to the west cannon.
 */
export const tordontDoubleTen = defenderScript({
  id: "w10-tordont-dbl",
  name: "Tordont dbl",
  role: "defender",
  waves: [10],
  params: {},
  create() {
    // the farthest west that renders the stack on the trap food, out of sight of the healer spawn
    const renderEdge = tile(31, 31);
    // a tile on the way there, out of sight of the 42s healer spawn
    const outOfSight = tile(SOUTH_EAST_OF_TRAP.x - 2, renderEdge.y);
    return function* (d) {
      yield* stackInLoop(d, tile(37, 43));
      yield* d.dropCallOnArrival(1, () => tile(38, 41));
      yield* d.waitUntil(() => d.ticksToArrive() === 0);
      yield* d.walkTo(tile(38, 35));
      yield* d.waitUntilTime(37.8);
      yield* d.startWalking(NORTH_WEST_OF_TRAP);
      yield* d.dropCallOnArrival(1, () => SOUTH_EAST_OF_TRAP);
      yield* d.dropCallOnArrival(TRAP_FOOD - 1, () => outOfSight);
      yield* d.waitUntilOn(outOfSight);
      yield* d.startWalking(renderEdge);
      yield* hideFromHealerSpawn(d, 42.0);
      yield* hideFromHealerSpawn(d, 48.0);
      yield* d.waitUntilTime(49.8);
      yield* d.walkTo(tile(renderEdge.x - 1, renderEdge.y + 1));
      yield* lureHealerSpawn(d, 54.0);
      yield* d.walkTo(WEST_CANNON);
    };
  },
});

/**
 * Feeds the first runner on the trap and lays the loop the others stack up in, ending with food on the loop's east
 * tile as the defender walks on to `next`.
 */
function* stackInLoop(d: DefenderApi, next: Tile): ScriptSteps {
  yield* d.waitUntilTime(PERFECT_STOCK_CLICK);
  yield* d.stock();
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropCallOnArrival(1, () => HIDING_TILE);
  yield* hideFromHealerSpawn(d, 12.0);
  // also lands the loop's first food just after runner 1 searches on tick 23, so it doesn't see the loop
  yield* d.startWalking(LOOP_ENTRY);
  yield* d.dropCallOnArrival(1);
  yield* d.startWalking(LOOP_WEST);
  yield* d.dropCallOnArrival(1);
  yield* d.walkTo(LOOP_SOUTH);
  // runner 1 must head for the trap food and runner 2 for this food
  yield* d.waitUntil(() => targets(d.game.runner(1), NORTH_WEST_OF_TRAP));
  if (targets(d.game.runner(2), NORTH_WEST_OF_TRAP)) {
    d.note("runner 2 targeted the trap food");
  }
  yield* d.dropCall(1);
  if (wentWestTwice(d.game.runner(1))) {
    // its path to the trap food crosses the loop's east food, and a bump splits the stack
    yield* d.walkTo(tile(LOOP_EAST.x + 1, LOOP_EAST.y + 1));
    yield* d.waitUntil(() => (d.game.runner(1)?.position.x ?? Infinity) >= LOOP_EAST.x);
  }
  yield* d.startWalking(LOOP_EAST);
  yield* d.dropCallOnArrival(1, () => next);
}

// the stack eats together on a search tick, which needs it rendered
function* waitForMultikill(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => d.game.runners.every((runner) => runner.dying));
}

function targets(runner: RunnerView | undefined, at: Tile): boolean {
  const target = runner?.target;
  return target !== undefined && target !== null && sameTile(target.tile, at);
}

function wentWestTwice(runner: RunnerView | undefined): boolean {
  const [first, second] = runner?.freeMovements ?? [];
  return first === "west" && second === "west";
}
