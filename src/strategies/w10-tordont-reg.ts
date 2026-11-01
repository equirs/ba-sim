import {
  defenderScript,
  EAST_TRAP,
  LOOP_EAST,
  LOOP_WEST,
  lureHealerSpawn,
  stackInLoop,
  targetsTile,
  tile,
  WEST_CANNON,
  type DefenderApi,
  type ScriptSteps,
} from "ba-sim";

const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
const TRAP_FOOD = 5;

/**
 * The Tordont reg 10 strat. Food north-west of the trap kills the first runner, and food in a loop west of the trap
 * stacks up the other five. Once the loop runs out they all walk to the food south of the trap and die together at
 * 63.0, while the defender lures the 60s healer to the west cannon.
 */
export default defenderScript({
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
      yield* d.waitUntil(() => d.game.runners.some((runner) => targetsTile(runner, LOOP_WEST)));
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

// the stack eats together on a search tick, which needs it rendered
function* waitForMultikill(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => d.game.runners.every((runner) => runner.dying));
}
