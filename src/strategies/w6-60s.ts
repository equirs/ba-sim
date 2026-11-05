import { defenderScript, sameTile, tile, type DefenderApi, type Food, type RunnerView, type ScriptSteps } from "ba-sim";
import { hideFromHealerSpawn, STOCK_CLICK } from "ba-sim/strats";
import {
  EAST_OF_TRAP,
  HAMMER_SPAWN,
  HENKE_MAINSTACK,
  LOG_SPAWNS,
  NEXT_TO_TRAP,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
  SOUTH_EAST_OF_TRAP,
  TRAIL,
} from "ba-sim/tiles";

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
// south of the stack, since a step north body blocks a last runner coming to it
const MULTI_STEP_OFF = tile(NEXT_TO_TRAP.x, NEXT_TO_TRAP.y - 2);
// the held runners' cycle tick to step off the north food on
const STEP_OFF_CYCLE_TICK = 4;
// where the healer player body blocks the 42s healer
const HEALER_BLOCK = tile(46, 39);
const BLOCKED_SPOT = tile(47, 39);
const FORTY_TWO_SECOND_ID = 5;
// the last step out that leaves time to drop, repair and multikill at 54.0
const LAST_STEP_OUT = 48.0;
const [WEST_LOGS, EAST_LOGS] = LOG_SPAWNS;

/**
 * The 60s wave 6 strat, an east start that leads the healers: the 6s and 42s healers to the east wall, away from the
 * 12s and 24s healers' sight. Repairs on the north trap food, then stacks the last runners next to the trap for a
 * multikill at 54.0, or at 57.0 if an earlier runner is late to the stack. That kills them by 61.8, which the main
 * extends for.
 */
export default defenderScript({
  id: "w6-60s",
  name: "60s",
  role: "defender",
  waves: [6],
  params: { stockClick: STOCK_CLICK },
  *run(d, { stockClick }) {
    const firstCall = d.call;
    yield* d.waitUntilTime(stockClick);
    yield* d.stock();
    yield* d.walkTo(WALL_APPROACH);
    yield* d.startWalking(EAST_WALL);
    // relures runners that crash south
    yield* d.waitUntilOn(EAST_WALL);
    yield* d.drop(1, d.badFood);
    yield* hideFromHealerSpawn(d, 12.0);
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropOnArrival(4);
    yield* stockMainstack(d);
    yield* d.take(EAST_LOGS, "logs");
    yield* d.walkTo(LOGS_HIDING_TILE);
    yield* hideFromHealerSpawn(d, 24.0);
    yield* d.take(WEST_LOGS, "logs");
    yield* repairOnNorthFood(d, firstCall);
    yield* stockSecondCall(d);
  },
});

// drops a trail and the Shir mainstack, and recovers a first runner that went west twice
function* stockMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(SHIR_MAINSTACK);
  yield* d.waitUntilOn(TRAIL);
  yield* d.drop(1, d.badFood);
  const recover = wentWestTwice(d, 1);
  if (wentWestAndSouth(d, 1)) {
    yield* d.startWalking(HENKE_MAINSTACK);
  }
  yield* d.dropOnArrival(recover ? SHIR_MAINSTACK_FOOD - 1 : SHIR_MAINSTACK_FOOD);
  if (recover) {
    // in the zone the runner walks into, so it searches and finds the mainstack
    yield* d.startWalking(WEST_OF_HAMMER);
    yield* d.dropOnArrival(1);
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

// this runner hard crashes when it eats a Shir mainstack, but soft crashes on a Henke one
function wentWestAndSouth(d: DefenderApi, n: number): boolean {
  const [first, second] = d.game.runner(n)?.freeMovements ?? [];
  return (first === "west" && second === "south") || (first === "south" && second === "west");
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
    yield* d.drop(1);
  }
  yield* d.waitUntil(lastKill);
  yield* d.repair();
  d.note("repaired on the north food");
}

// Waits for the healer player on the block and the 42s beside them, since stepping out sooner pulls the 42s off that tile
function fortyTwoIsBlocked(d: DefenderApi): boolean {
  const onBlock = d.game.positionsOf("healer").some((position) => sameTile(position, HEALER_BLOCK));
  const healer = d.game.healers.find(({ id }) => id === FORTY_TWO_SECOND_ID);
  const chasing = healer?.target?.kind === "player" && sameTile(healer.target.position, d.me.position);
  return onBlock && (healer === undefined || !chasing || sameTile(healer.position, BLOCKED_SPOT));
}

// a runner that reaches the stack after a later spawned one finds its food eaten, and walks off
function earlierRunnerIsLate(d: DefenderApi): boolean {
  const stacked = (runner: RunnerView) =>
    Math.abs(runner.position.x - NEXT_TO_TRAP.x) + Math.abs(runner.position.y - NEXT_TO_TRAP.y) <= 1;
  const living = d.game.runners.filter((runner) => !runner.dying);
  return living.some((runner) => !stacked(runner) && living.some((other) => stacked(other) && other.id > runner.id));
}

function* stockSecondCall(d: DefenderApi): ScriptSteps {
  // runners held off the north food then step onto it at cycle tick 6 and eat at 7, so the others soft crash
  yield* d.waitUntil(() =>
    d.game.runners.every((runner) => !targetsNorthFood(runner) || runner.cycleTick === STEP_OFF_CYCLE_TICK),
  );
  yield* d.startWalking(SOUTH_EAST_OF_TRAP);
  yield* d.dropOnArrival(1, RELURE_TILE);
  yield* d.dropOnArrival(1, EAST_OF_TRAP);
  yield* d.waitUntilTime(45.0);
  yield* d.waitUntil(() => fortyTwoIsBlocked(d) || d.time >= LAST_STEP_OUT);
  yield* d.startWalking(NEXT_TO_TRAP);
  yield* d.dropOnArrival(4);
  yield* d.repair();
  d.note("repaired next to the trap");
  yield* d.waitUntilTime(54.0);
  if (earlierRunnerIsLate(d)) {
    d.note("held the multikill until 57.0");
    yield* d.waitUntilTime(57.0);
  }
  yield* d.startWalking(MULTI_STEP_OFF);
}
