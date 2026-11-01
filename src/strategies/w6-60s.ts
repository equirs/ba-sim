import {
  defenderScript,
  EAST_OF_TRAP,
  HAMMER_SPAWN,
  hideFromHealerSpawn,
  LOG_SPAWNS,
  NEXT_TO_TRAP,
  NORTH_OF_TRAP,
  sameTile,
  SHIR_MAINSTACK,
  SOUTH_EAST_OF_TRAP,
  STOCK_CLICK,
  tile,
  TRAIL,
  type DefenderApi,
  type Food,
  type RunnerView,
  type ScriptSteps,
} from "ba-sim";

// the 60s strat's tiles, by the east wall, where the 6s healer follows the defender to
const WALL_APPROACH = tile(46, 31);
const EAST_WALL = tile(47, 29);
const SHIR_MAINSTACK_FOOD = 5;
const PAST_MAINSTACK = tile(SHIR_MAINSTACK.x + 4, SHIR_MAINSTACK.y);
const WEST_OF_HAMMER = tile(HAMMER_SPAWN.x - 1, HAMMER_SPAWN.y);
// two tiles west of the west logs, out of sight of the 24s healer
const LOGS_HIDING_TILE = tile(26, 45);
// off the runners' path to the north trap food, a step from it
const BESIDE_NORTH_FOOD = tile(46, 36);
// pulls the last runners from the mainstack to the trap
const RELURE_TILE = tile(45, 38);
const MULTI_STEP_OFF = BESIDE_NORTH_FOOD;
// the held runners' cycle tick to step off the north food on
const STEP_OFF_CYCLE_TICK = 4;
const [WEST_LOGS, EAST_LOGS] = LOG_SPAWNS;

/**
 * The 60s wave 6 strat, an east start that leads the healers: the 6s and 42s healers to the east wall, away from the
 * 12s and 24s healers' sight. Repairs on the north trap food, then stacks the last runners next to the trap for a
 * multikill at 54.0. Fails to kill every runner by 60.0 in about 1 in 17 waves, mostly after early runners crash.
 */
export default defenderScript({
  id: "w6-60s",
  name: "60s",
  role: "defender",
  waves: [6],
  params: { stockClick: STOCK_CLICK },
  create({ stockClick }) {
    return function* (d) {
      const firstCall = d.call;
      yield* d.waitUntilTime(stockClick);
      yield* d.stock();
      yield* d.walkTo(WALL_APPROACH);
      yield* d.startWalking(EAST_WALL);
      // relures runners that crash south
      yield* d.waitUntilOn(EAST_WALL);
      yield* d.dropBad(1);
      yield* hideFromHealerSpawn(d, 12.0);
      yield* d.startWalking(NORTH_OF_TRAP);
      yield* d.dropCallOnArrival(4);
      yield* stockMainstack(d);
      yield* d.take(EAST_LOGS, "logs");
      yield* d.walkTo(LOGS_HIDING_TILE);
      yield* hideFromHealerSpawn(d, 24.0);
      yield* d.take(WEST_LOGS, "logs");
      yield* repairOnNorthFood(d, firstCall);
      yield* stockSecondCall(d);
    };
  },
});

// drops a trail and the Shir mainstack, and recovers a first runner that went west twice
function* stockMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(SHIR_MAINSTACK);
  yield* d.dropBadOn(TRAIL);
  const recover = wentWestTwice(d, 1);
  yield* d.dropCallOnArrival(recover ? SHIR_MAINSTACK_FOOD - 1 : SHIR_MAINSTACK_FOOD);
  if (recover) {
    // in the zone the runner walks into, so it searches and finds the mainstack
    yield* d.startWalking(WEST_OF_HAMMER);
    yield* d.dropCallOnArrival(1);
    d.note("recovered a ww first runner");
  } else {
    // where the 18s healer loses track of the defender
    yield* d.walkTo(PAST_MAINSTACK);
  }
}

function wentWestTwice(d: DefenderApi, n: number): boolean {
  const [first, second] = d.game.runner(n)?.freeMovements ?? [];
  return first === "west" && second === "west";
}

function targetsNorthFood(runner: RunnerView): boolean {
  return runner.target !== null && sameTile(runner.target.tile, NORTH_OF_TRAP);
}

/**
 * Steps onto the north trap food once a runner reaches it, since standing there first holds runners off it, and adds
 * a food of the second call. Repairs as the runner eats, so the repair outlasts its kill, and holds the next runners
 * off the food until it's done.
 */
function* repairOnNorthFood(d: DefenderApi, firstCall: Food): ScriptSteps {
  const lastKill = () => d.game.traps.east.charges === 0 || d.game.runners.some((runner) => runner.dying);
  yield* d.walkTo(BESIDE_NORTH_FOOD);
  yield* d.waitUntil(() => lastKill() || d.game.runners.some((runner) => sameTile(runner.position, NORTH_OF_TRAP)));
  yield* d.walkTo(NORTH_OF_TRAP);
  if (d.call !== firstCall) {
    yield* d.dropCall(1);
  }
  yield* d.waitUntil(lastKill);
  yield* d.repair();
  d.note("repaired on the north food");
}

function* stockSecondCall(d: DefenderApi): ScriptSteps {
  // runners held off the north food then step onto it at cycle tick 6 and eat at 7, so the others soft crash
  yield* d.waitUntil(() =>
    d.game.runners.every((runner) => !targetsNorthFood(runner) || runner.cycleTick === STEP_OFF_CYCLE_TICK),
  );
  yield* d.startWalking(SOUTH_EAST_OF_TRAP);
  yield* d.dropCallOnArrival(1, () => RELURE_TILE);
  yield* d.dropCallOnArrival(1, () => EAST_OF_TRAP);
  yield* d.waitUntilTime(45.0);
  yield* d.startWalking(NEXT_TO_TRAP);
  yield* d.dropCallOnArrival(4);
  yield* d.repair();
  d.note("repaired next to the trap");
  yield* d.waitUntilTime(54.0);
  yield* d.startWalking(MULTI_STEP_OFF);
}
