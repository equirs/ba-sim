import { defenderScript, tile, type DefenderApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev } from "ba-sim/utils/basics";
import { collectorBlocksWest, RECOVERY_FOOD, recoverWestRunner } from "ba-sim/utils/defender";
import { holdTile } from "ba-sim/utils/movement";
import { seenMoves } from "ba-sim/utils/penance";
import {
  DELAY_POST_MAINSTACK,
  EAST_TRAP,
  HENKE_MAINSTACK,
  HENKE_TRAIL,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  TWO_EAST_OF_TRAP,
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

// beside the trap food, where a first east or west runner gets bumped instead of crashing
const BESIDE_TRAP_FOOD = tile(NORTH_WEST_OF_TRAP.x - 1, NORTH_WEST_OF_TRAP.y);
// a few ticks on the delay tile let the healer get more food on the 12s healer
const TO_TRAP_FOOD = 15.6;
const MULTIKILL = 36.0;
// how near the trap food every runner left must be to die in the multikill
const MULTIKILL_REACH = 5;
const MULTIKILL_RETRY = 6.0;
const TEAM_MAINSTACK_FOOD = 4;
// The collector waits on the delay tile, so the defender waits south of it, which still blocks. Sharing it gains
// nothing, and either player leaving would phase the other and free the 12s healer.
const SOUTH_OF_DELAY_TILE = tile(DELAY_POST_MAINSTACK.x, DELAY_POST_MAINSTACK.y - 1);
// The 6s healer stands there while the healer feeds it, so the defender waits a tile west until it has its 2 foods,
// which keeps players from standing on top of it
const WEST_OF_WAIT = tile(SOUTH_OF_DELAY_TILE.x - 1, SOUTH_OF_DELAY_TILE.y);
const SIXES_FOODS = 2;

// Plays the permless solo strat, which leads every runner of any perm onto the food north of the trap by 42.0. Its
// clicks are tick-perfect. the collector heads for its block well before this, while an idle one stays at the start
const COLLECTOR_CHECK = 6.0;
const PERMLESS_TRAP_FOOD = 1;
const PERMLESS_BAD_FOOD = tile(39, 40);
const TO_PERMLESS_WAIT = 12.0;
// the bad food on (39,40) draws a runner in, and the defender takes it back before the runner can eat it
const BACK_ON_BAD_FOOD = 16.2;
const OFF_BAD_FOOD = 18.0;
const BESIDE_PERMLESS_WAIT = tile(NORTH_FOOD.x + 1, NORTH_FOOD.y);
const TAKE_BAD_FOOD = 19.8;
const TO_SOUTH_WAIT = 21.0;
const SOUTH_WAIT = tile(39, 42);
const TO_LURE_FOOD = 24.0;
const LURE_FOOD = tile(35, 45);
const TO_SPAWN_BLOCK = 25.8;
const TO_TRAP_SIDE = 26.4;
const TRAP_SIDE = tile(EAST_TRAP.x, EAST_TRAP.y + 3);
const ONTO_TRAP_FOOD = 28.8;
const PERMLESS_DROP = 30.0;
const PERMLESS_TRAP_STACK = 3;
const OFF_TRAP_FOOD = tile(EAST_TRAP.x, EAST_TRAP.y + 7);

/**
 * Standard wave 4, which kills every runner by 42.0 without logs or repairs. Drops trap food north-west of the trap, a
 * bad trail and the Henke mainstack. With the collector blocking west runners, it waits beside the trap food, stands on
 * it once a runner dies, and steps off for a multikill at 36.0. Without one, it plays the solo strat used in leeches: a
 * reaction to the first runner, food for the next two, a spawn block until 26.4, then the trap food until the
 * multikill. "Solo permless" plays the solo strat instead, the same for every runner perm.
 */
export default defenderScript({
  id: "w4-standard-def",
  name: "Standard def",
  role: "defender",
  waves: [4],
  formats: ["DuoAtt"],
  params: { soloPermless: { kind: "toggle", label: "Solo permless", default: false } },
  *run(d, { soloPermless }) {
    d.keepCalling();
    yield* d.stock();
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    if (soloPermless) {
      yield* d.waitUntilTime(COLLECTOR_CHECK);
      if (!collectorBlocksWest(d)) {
        yield* permless(d);
        return;
      }
    }
    yield* d.dropOnArrival(DEFAULT_FOOD.trap, HENKE_MAINSTACK);
    if (collectorBlocksWest(d)) {
      yield* henkeMainstack(d, () => WEST_OF_WAIT, TEAM_MAINSTACK_FOOD);
      yield* withCollector(d);
    } else {
      yield* henkeMainstack(d, () => firstReaction(d));
      yield* solo(d);
    }
  },
});

function* permless(d: DefenderApi): ScriptSteps {
  yield* d.dropOnArrival(PERMLESS_TRAP_FOOD, HENKE_MAINSTACK);
  yield* d.waitUntilOn(HENKE_TRAIL);
  yield* d.drop(1, d.badFood);
  yield* d.dropOnArrival(1, PERMLESS_BAD_FOOD, d.badFood);
  yield* d.dropOnArrival(1, null, d.badFood);
  yield* d.waitUntilTime(TO_PERMLESS_WAIT);
  yield* d.send(d.clicks.walk(NORTH_FOOD));
  yield* d.waitUntilTime(BACK_ON_BAD_FOOD);
  yield* d.send(d.clicks.walk(PERMLESS_BAD_FOOD));
  yield* d.waitUntilTime(OFF_BAD_FOOD);
  yield* d.send(d.clicks.walk(BESIDE_PERMLESS_WAIT));
  yield* d.waitUntilTime(TAKE_BAD_FOOD);
  yield* d.send(d.clicks.take(PERMLESS_BAD_FOOD, d.badFood));
  yield* d.waitUntilTime(TO_SOUTH_WAIT);
  yield* d.send(d.clicks.walk(SOUTH_WAIT));
  yield* d.waitUntilTime(TO_LURE_FOOD);
  yield* d.startWalking(LURE_FOOD);
  yield* d.dropOnArrival(1);
  yield* d.waitUntilTime(TO_SPAWN_BLOCK);
  yield* d.send(d.clicks.walk(WEST_OF_RUNNER_SPAWN));
  yield* d.waitUntilTime(TO_TRAP_SIDE);
  yield* d.send(d.clicks.walk(TRAP_SIDE));
  yield* d.waitUntilTime(ONTO_TRAP_FOOD);
  yield* d.send(d.clicks.walk(NORTH_OF_TRAP));
  yield* d.waitUntilTime(PERMLESS_DROP);
  yield* d.send(...d.clicks.drop(yield* d.hearCall(), PERMLESS_TRAP_STACK), d.clicks.walk(OFF_TRAP_FOOD));
}

function* withCollector(d: DefenderApi): ScriptSteps {
  const sixesFed = () => (d.game.healer(1)?.foodsEaten ?? 0) >= SIXES_FOODS;
  yield* d.waitUntil(() => sixesFed() || d.time >= TO_TRAP_FOOD, Infinity);
  if (d.time < TO_TRAP_FOOD) {
    yield* d.send(d.clicks.walk(SOUTH_OF_DELAY_TILE));
  }
  yield* d.waitUntilTime(TO_TRAP_FOOD);
  yield* d.walkTo(BESIDE_TRAP_FOOD);
  yield* d.waitUntil(() => d.game.runners.some(({ dying }) => dying), Infinity);
  // a walk, as with shift-click, since a left-click on the food would take it
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  yield* multikill(d);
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
  yield* multikill(d);
}

// steps off the trap food once every runner left is near enough to die in the multikill, since a bumped first runner
// delays the last spawn. It steps off on a spawn's 6s cadence, which keeps the runners eating together.
function* multikill(d: DefenderApi): ScriptSteps {
  const near = ({ position }: { position: Tile }) => chebyshev(position, NORTH_WEST_OF_TRAP) <= MULTIKILL_REACH;
  const ready = () => d.game.runnersToSpawn === 0 && d.game.runners.every((r) => r.dying || near(r));
  for (let at = MULTIKILL; ; at += MULTIKILL_RETRY) {
    yield* d.waitUntilTime(at);
    if (ready()) break;
  }
  yield* d.startWalking(TWO_EAST_OF_TRAP);
}

// where to head after the mainstack, once the first runner's direction is known
function firstReaction(d: DefenderApi): Tile | null {
  const reactions = { west: RECOVERY_FOOD, east: EAST_RUNNER_BLOCK, south: DELAY_POST_MAINSTACK } as const;
  const first = seenMoves(d, 1)[0];
  return first === undefined ? null : reactions[first];
}

/**
 * Waits, then drops once the first runner has eaten trap food, since food dropped earlier would draw it away. A first
 * south runner gets food further south, and a second if the next runner went south or east.
 */
function* dropForNextRunners(d: DefenderApi, firstWentSouth: boolean): ScriptSteps {
  // with a first south runner, the defender waits 4 east of Shir's mainstack. Otherwise they wait on its drop tile,
  // which is off the second runner's way to the trap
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
