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
const TEAM_MAINSTACK_FOOD = 4;
// Coll is on the delay tile, so stand south of it, still blocks. If you share the tile, whoever leaves first phases the
// other and frees the 12s healer.
const SOUTH_OF_DELAY_TILE = tile(DELAY_POST_MAINSTACK.x, DELAY_POST_MAINSTACK.y - 1);
// 6s healer stands there while being fed, so wait 1w until it has its 2 foods to avoid stacking on it
const WEST_OF_WAIT = tile(SOUTH_OF_DELAY_TILE.x - 1, SOUTH_OF_DELAY_TILE.y);

// coll leaves to block well before this, an idle one stays at the start
const COLLECTOR_CHECK = 6.0;

const TRAP_FOOD = 4;

/**
 * Standard wave 4, no logs or repairs. Place nw trap food, bad trail, Henke ms.
 * If coll is blocking, wait beside trap food, stand on it once a runner dies, multi at 36.0.
 * If not, react to first runner, drop for the next two, block spawn until 26.4, then multi. "Solo permless" replaces
 * this with a strat that's the same for every perm.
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
    yield* d.dropOnArrival(TRAP_FOOD, HENKE_MAINSTACK);
    if (collectorBlocksWest(d)) {
      yield* henkeMainstack(d, () => WEST_OF_WAIT, TEAM_MAINSTACK_FOOD);
      yield* withCollector(d);
    } else {
      yield* henkeMainstack(d, () => firstReaction(d));
      yield* solo(d);
    }
  },
});

const NORTH_FOOD = tile(40, 41);
const PERMLESS_TRAP_FOOD = 1;
const PERMLESS_BAD_FOOD = tile(39, 40);
const TO_PERMLESS_WAIT = 12.0;
// bad food on (39,40) lures a runner in, take it back before it can eat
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

// permless solo strat, brings every runner to the food north of trap by 42.0. clicks are tick perfect
function* permless(d: DefenderApi): ScriptSteps {
  yield* d.dropOnArrival(PERMLESS_TRAP_FOOD, HENKE_MAINSTACK);
  yield* d.waitUntilOn(HENKE_TRAIL);
  yield* d.drop(1, d.badFood);
  yield* d.dropOnArrival(1, PERMLESS_BAD_FOOD, d.badFood);
  yield* d.dropOnArrival(1, null, d.badFood);
  yield* d.waitUntilTime(TO_PERMLESS_WAIT);
  yield* d.startWalking(NORTH_FOOD);
  yield* d.waitUntilTime(BACK_ON_BAD_FOOD);
  yield* d.startWalking(PERMLESS_BAD_FOOD);
  yield* d.waitUntilTime(OFF_BAD_FOOD);
  yield* d.startWalking(BESIDE_PERMLESS_WAIT);
  yield* d.waitUntilTime(TAKE_BAD_FOOD);
  yield* d.send(d.clicks.take(PERMLESS_BAD_FOOD, d.badFood));
  yield* d.waitUntilTime(TO_SOUTH_WAIT);
  yield* d.startWalking(SOUTH_WAIT);
  yield* d.waitUntilTime(TO_LURE_FOOD);
  yield* d.startWalking(LURE_FOOD);
  yield* d.dropOnArrival(1);
  yield* d.waitUntilTime(TO_SPAWN_BLOCK);
  yield* d.startWalking(WEST_OF_RUNNER_SPAWN);
  yield* d.waitUntilTime(TO_TRAP_SIDE);
  yield* d.startWalking(TRAP_SIDE);
  yield* d.waitUntilTime(ONTO_TRAP_FOOD);
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntilTime(PERMLESS_DROP);
  yield* d.dropAndWalk(PERMLESS_TRAP_STACK, OFF_TRAP_FOOD, yield* d.hearCall());
}

const MAINSTACK_FOOD = 3;

// bad trail and Henke ms, then walk to the next tile on the same tick if known
function* henkeMainstack(d: DefenderApi, next: () => Tile | null, mainstack = MAINSTACK_FOOD): ScriptSteps {
  yield* d.waitUntilOn(HENKE_TRAIL);
  yield* d.drop(1, d.badFood);
  yield* d.dropOnArrival(mainstack, next);
}

// beside trap food, bumps an e or w first runner instead of letting it crash
const BESIDE_TRAP_FOOD = tile(NORTH_WEST_OF_TRAP.x - 1, NORTH_WEST_OF_TRAP.y);
// a few ticks on the delay tile lets healer get more food on the 12s
const TO_TRAP_FOOD = 15.6;
const SIXES_FOODS = 2;

function* withCollector(d: DefenderApi): ScriptSteps {
  const sixesFed = () => (d.game.healer(1)?.foodsEaten ?? 0) >= SIXES_FOODS;
  yield* d.waitUntil(() => sixesFed() || d.time >= TO_TRAP_FOOD, Infinity);
  if (d.time < TO_TRAP_FOOD) {
    yield* d.startWalking(SOUTH_OF_DELAY_TILE);
  }
  yield* d.waitUntilTime(TO_TRAP_FOOD);
  yield* d.walkTo(BESIDE_TRAP_FOOD);
  yield* d.waitUntil(() => d.game.runners.some(({ dying }) => dying), Infinity);
  // walk (shift-click), left-clicking would take the food
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  yield* multikill(d);
}

const MULTIKILL = 36.0;
// every runner left must be this close to trap food to die in the multi
const MULTIKILL_REACH = 5;
const MULTIKILL_RETRY = 6.0;

// Step off once every runner left is close enough, since a bumped first runner delays the last spawn. Must be on a 6s
// spawn cycle so they eat together.
function* multikill(d: DefenderApi): ScriptSteps {
  const near = ({ position }: { position: Tile }) => chebyshev(position, NORTH_WEST_OF_TRAP) <= MULTIKILL_REACH;
  const ready = () => d.game.runnersToSpawn === 0 && d.game.runners.every((r) => r.dying || near(r));
  for (let at = MULTIKILL; ; at += MULTIKILL_RETRY) {
    yield* d.waitUntilTime(at);
    if (ready()) break;
  }
  yield* d.startWalking(TWO_EAST_OF_TRAP);
}

// standing here until 13.8 delays an e first runner by a tick
const EAST_RUNNER_BLOCK = tile(37, 45);

// where to go after ms, once you see the first runner's move
function firstReaction(d: DefenderApi): Tile | null {
  const reactions = { west: RECOVERY_FOOD, east: EAST_RUNNER_BLOCK, south: DELAY_POST_MAINSTACK } as const;
  const first = seenMoves(d, 1)[0];
  return first === undefined ? null : reactions[first];
}

// latest click back to trap food depends on the distance from here
const WAITING_TILE = tile(EAST_TRAP.x - 1, 41);
// any later and a second e runner eats the trap food first
const TRAP_FOOD_CLICK = 31.2;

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
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  yield* multikill(d);
}

const BESIDE_DELAY_TILE = tile(DELAY_POST_MAINSTACK.x - 1, DELAY_POST_MAINSTACK.y);
const BESIDE_NORTH_FOOD = tile(NORTH_FOOD.x - 1, NORTH_FOOD.y);

const SOUTH_FOOD = tile(40, 44);

/**
 * Drop once the first runner has eaten trap food, any earlier would pull it away. If first was s, drop further south,
 * plus a second if the next is s or e.
 */
function* dropForNextRunners(d: DefenderApi, firstWentSouth: boolean): ScriptSteps {
  // if first was s, wait 4e of Shir ms. otherwise wait on the drop tile, out of the second runner's path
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
