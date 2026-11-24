import { chebyshev, defenderScript, tile, type DefenderApi, type ScriptSteps, type Tile } from "ba-sim";
import { holdTile } from "ba-sim/strats";
import {
  DELAY_POST_MAINSTACK,
  EAST_OF_TRAP,
  EAST_TRAP,
  HENKE_MAINSTACK,
  HENKE_TRAIL,
  NORTH_WEST_OF_TRAP,
  RUNNER_SPAWN,
  WEST_OF_RUNNER_SPAWN,
} from "ba-sim/tiles";

// where standing until 13.8 delays a first east runner's walk to the trap food by a tick
const EAST_RUNNER_BLOCK = tile(37, 45);
const SOUTH_FOOD = tile(40, 44);
const NORTH_FOOD = tile(40, 41);
// the latest click onto the trap food depends on how far this is from it
const WAITING_TILE = tile(EAST_TRAP.x - 1, 41);
// clicking from the waiting tile onto the trap food any later lets a second east runner eat it first
const TRAP_FOOD_CLICK = 31.2;

// beside the trap food, where a first east or west runner gets bumped instead of crashing (user)
const BESIDE_TRAP_FOOD = tile(NORTH_WEST_OF_TRAP.x - 1, NORTH_WEST_OF_TRAP.y);
// a few ticks on the delay tile let the healer get more food on the 12s healer (user)
const TO_TRAP_FOOD = 15.6;
const MULTIKILL = 36.0;
const TEAM_MAINSTACK_FOOD = 4;
// a collector this close to the runner spawn once the trap food is down blocks the west runners
const COLLECTOR_BLOCKING = 15;
// The collector waits on the delay tile, so the defender waits south of it, which still blocks (user). Sharing it gains
// nothing, and either player leaving would phase the other and free the 12s healer.
const SOUTH_OF_DELAY_TILE = tile(DELAY_POST_MAINSTACK.x, DELAY_POST_MAINSTACK.y - 1);
// The 6s healer stands there while the healer feeds it, so the defender waits a tile west until it has its 2 foods,
// which keeps players from standing on top of it (user)
const WEST_OF_WAIT = tile(SOUTH_OF_DELAY_TILE.x - 1, SOUTH_OF_DELAY_TILE.y);
const SIXES_FOODS = 2;

/**
 * Standard wave 4, which kills every runner by 42.0 without logs or repairs. Drops trap food north-west of the trap, a
 * bad trail and the Henke mainstack. With the collector blocking west runners, it waits beside the trap food, stands on
 * it once a runner dies, and steps off for a multikill at 36.0. Without one, it plays the solo strat used in leeches:
 * a reaction to the first runner, food for the next two, a spawn block until 26.4, then the trap food until the
 * multikill.
 */
export default defenderScript({
  id: "w4-def",
  name: "Standard",
  role: "defender",
  waves: [4],
  *run(d) {
    d.keepCalling();
    yield* trapFoodSetUp(d);
    if (collectorBlocks(d)) {
      yield* henkeMainstack(d, () => WEST_OF_WAIT, TEAM_MAINSTACK_FOOD);
      yield* withCollector(d);
    } else {
      yield* henkeMainstack(d, () => firstReaction(d));
      yield* solo(d);
    }
  },
});

function collectorBlocks(d: DefenderApi): boolean {
  const [collector] = d.game.players("collector");
  return collector !== undefined && chebyshev(collector.position, RUNNER_SPAWN) <= COLLECTOR_BLOCKING;
}

function* withCollector(d: DefenderApi): ScriptSteps {
  const sixesFed = () => (d.game.healers.find(({ id }) => id === 1)?.foodsEaten ?? 0) >= SIXES_FOODS;
  yield* d.waitUntil(() => sixesFed() || d.time >= TO_TRAP_FOOD, Infinity);
  if (d.time < TO_TRAP_FOOD) {
    yield* d.send(d.clicks.walk(SOUTH_OF_DELAY_TILE));
  }
  yield* d.waitUntilTime(TO_TRAP_FOOD);
  yield* d.walkTo(BESIDE_TRAP_FOOD);
  yield* d.waitUntil(() => d.game.runners.some(({ dying }) => dying), Infinity);
  // a walk, as with shift-click, since a left-click on the food would take it
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  yield* d.waitUntilTime(MULTIKILL);
  yield* d.startWalking(EAST_OF_TRAP);
}

function* solo(d: DefenderApi): ScriptSteps {
  const first = yield* d.firstMovementOf(1);
  if (first === "west") {
    yield* recoverWestRunner(d);
  } else if (first === "east") {
    yield* d.walkTo(EAST_RUNNER_BLOCK);
    yield* d.waitUntilTime(13.8);
  }
  yield* dropForNextRunners(d, first === "south");
  yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
  d.note("blocking the spawn");
  yield* d.waitUntilTime(26.4);
  yield* d.walkTo(WAITING_TILE);
  yield* d.waitUntilTime(TRAP_FOOD_CLICK);
  // a walk, as with shift-click, since a left-click on the food would take it
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  yield* d.waitUntilTime(MULTIKILL);
  yield* d.startWalking(EAST_OF_TRAP);
}

// where to head after the mainstack, once the first runner's direction is known
function firstReaction(d: DefenderApi): Tile | null {
  const reactions = { west: RECOVERY_FOOD, east: EAST_RUNNER_BLOCK, south: DELAY_POST_MAINSTACK } as const;
  const first = d.game.runner(1)?.freeMovements[0];
  return first === undefined ? null : reactions[first];
}

/**
 * Waits, then drops once the first runner has eaten trap food, since food dropped earlier would draw it away. A first
 * south runner gets food further south, and a second if the next runner went south or east.
 */
function* dropForNextRunners(d: DefenderApi, firstWentSouth: boolean): ScriptSteps {
  // a first south runner's wait is the usual tile 4 east of Shir's mainstack rather than its drop tile (user), and the
  // others' is the drop tile, which keeps off the second runner's way to the trap
  const [wait, aside] = firstWentSouth ? [DELAY_POST_MAINSTACK, BESIDE_DELAY_TILE] : [NORTH_FOOD, BESIDE_NORTH_FOOD];
  yield* holdTile(d, wait, aside, () => d.game.runner(1)?.dying !== false);
  d.note("first runner ate trap food");
  yield* d.walkTo(firstWentSouth ? SOUTH_FOOD : NORTH_FOOD);
  yield* d.drop(1);
  if (firstWentSouth && (yield* d.firstMovementOf(2)) !== "west") {
    yield* d.walkTo(NORTH_FOOD);
    yield* d.drop(1);
  }
}

// the west runner recovery drops food east of the trail, then waits north-west of it
export const RECOVERY_FOOD = tile(HENKE_TRAIL.x + 1, HENKE_TRAIL.y);
const RECOVERY_WAIT = tile(RECOVERY_FOOD.x - 1, RECOVERY_FOOD.y + 1);
// off the runners' ways, for stepping off and back when a teammate phases the defender (user)
const BESIDE_RECOVERY_WAIT = tile(RECOVERY_WAIT.x, RECOVERY_WAIT.y + 1);
const BESIDE_DELAY_TILE = tile(DELAY_POST_MAINSTACK.x - 1, DELAY_POST_MAINSTACK.y);
const BESIDE_NORTH_FOOD = tile(NORTH_FOOD.x - 1, NORTH_FOOD.y);

interface HenkeFood {
  readonly trap: number;
  readonly mainstack: number;
}

const DEFAULT_FOOD: HenkeFood = { trap: 4, mainstack: 3 };

/**
 * Stocks, then drops trap food north-west of the trap, a bad trail and the Henke mainstack. The mainstack drop walks
 * on to the next tile in the same tick, if there is one by then.
 */
export function* henkeSetUp(d: DefenderApi, next: () => Tile | null = () => null, food = DEFAULT_FOOD): ScriptSteps {
  yield* trapFoodSetUp(d, food.trap);
  yield* henkeMainstack(d, next, food.mainstack);
}

function* trapFoodSetUp(d: DefenderApi, trap = DEFAULT_FOOD.trap): ScriptSteps {
  yield* d.stock();
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(trap, HENKE_MAINSTACK);
}

function* henkeMainstack(d: DefenderApi, next: () => Tile | null, mainstack = DEFAULT_FOOD.mainstack): ScriptSteps {
  yield* d.waitUntilOn(HENKE_TRAIL);
  yield* d.drop(1, d.badFood);
  yield* d.dropOnArrival(mainstack, next);
}

/**
 * Recovers an unblocked first west runner, which would otherwise die late: drops food for it east of the trail, then
 * steps north-west to bump it. The runner then eats that food and the trap food right after, dying around 24.0.
 */
export function* recoverWestRunner(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(RECOVERY_FOOD);
  yield* d.dropOnArrival(1, RECOVERY_WAIT);
  d.note("recovery food landed");
  // a phased defender lets the runner through, and it hard crashes (user)
  yield* holdTile(d, RECOVERY_WAIT, BESIDE_RECOVERY_WAIT, () => d.time >= 16.8);
}
