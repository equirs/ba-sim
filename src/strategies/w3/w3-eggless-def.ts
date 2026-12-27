import { defenderScript, tile, type DefenderApi, type Direction, type ScriptSteps } from "ba-sim";
import { sameTile, waveSeconds } from "ba-sim/utils/basics";
import { collectorBlocksWest } from "ba-sim/utils/defender";
import { followsMe } from "ba-sim/utils/penance";
import {
  EAST_LOGS,
  EAST_TRAP,
  HENKE_MAINSTACK,
  HENKE_TRAIL,
  NORTH_OF_CANNON,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  SOUTH_WEST_OF_TRAP,
  WEST_OF_RUNNER_SPAWN,
  WEST_OF_TRAP,
} from "ba-sim/tiles";

// by perm: s s e e and e e e e
const TRAP_FOOD = 4;

// solo strat for when coll is idle. works on all perms, no trap food on the way down
const SOLO_DECISION = 6.0;

// blocked w counts as e
const east = (direction: Direction | null) => direction !== null && direction !== "south";

/**
 * Wave 3 without egg strats. Place trap food, then Henke ms. Bump first runner if it's e or blocked w, lose the 12s
 * healer if not e. Logs, repair once 2 runners die.
 * If 3rd runner is e, 1 food sw of trap. Multi from there if 4th is also e.
 * Call "e e" for main's stall. "Fix e e" leads the first runner to the trap instead of bumping it, no stall needed.
 */
export default defenderScript({
  id: "w3-eggless-def",
  name: "Eggless def",
  role: "defender",
  waves: [3],
  formats: ["DuoAtt"],
  params: { fixEE: { kind: "toggle", label: "Fix e e", default: false } },
  *run(d, { fixEE }) {
    d.keepCalling();
    yield* d.stock();
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.waitUntilTime(SOLO_DECISION);
    if (!collectorBlocksWest(d)) {
      yield* solo(d);
      return;
    }
    // standing on ms too early may block a s first runner for a tick, doesn't matter
    yield* d.dropOnArrival(TRAP_FOOD, HENKE_MAINSTACK);
    yield* d.waitUntil(() => d.me.position.x <= HENKE_TRAIL.x);
    yield* d.drop(1, d.badFood);
    const first = yield* d.firstMovementOf(1);
    const fixes = fixEE && east(first);
    yield* fixes ? leadFirstRunner(d) : bumpFirstRunner(d, first);
    yield* d.take(EAST_LOGS, "logs");
    const second = yield* d.firstMovementOf(2);
    if (east(first) && east(second)) {
      // lets main know whether to mind shield
      d.chat(fixes ? "e e fixed" : "e e");
    }
    if (fixes) {
      yield* pickUpReverseTrailFood(d);
    }
    yield* fixes && east(second) ? backAfterFix(d) : backToTrap(d, second);
    // repairing before 2 runners die is a waste
    yield* d.waitUntil(() => runnersDown(d) >= 2, Infinity);
    yield* d.repair("east");
    if (east(yield* d.firstMovementOf(3))) {
      yield* foodSouthWestOfTrap(d);
    }
  },
});

const SOLO_BAD_FOOD = tile(39, 40);
const SOLO_GOOD_FOOD = tile(41, 38);
const NORTH_OF_TRAP_FOOD = tile(NORTH_WEST_OF_TRAP.x, NORTH_WEST_OF_TRAP.y + 1);
// trap food, ctrl-click walking to drop on each tile. 1 more with bad food sw of trap
const SOLO_TRAP_FOOD = [
  { at: NORTH_WEST_OF_TRAP, count: 3 },
  { at: WEST_OF_TRAP, count: 2 },
];
// stand on the bad food until now so runners can't eat it
const OFF_BAD_FOOD = 18.0;
// block a w 12s runner here
const WEST_BUMP = tile(33, 46);
const TO_LOGS_SIDE = 19.8;
const TO_SOLO_LOGS = 20.4;
const BY_THE_CAVE = tile(39, 46);
const TO_CAVE = 22.2;
const TO_FIRST_BLOCK = 25.2;
// when to block 24s and 30s runners from the west
const RESERVE_BLOCKS = [26.4, 32.4];
// path back to trap around a w 24s runner, walking straight would bump it
const AROUND_WEST_RESERVE = tile(43, 39);
const AROUND_UNTIL = 34.8;
const SOLO_REPAIR = 36.0;
const TO_LAST_FOOD = 39.6;

function* solo(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(HENKE_MAINSTACK);
  // a step off at a walk lands the bad food on the mainstack
  yield* d.send(d.clicks.ctrl(d.clicks.walk(SOUTH_WEST_OF_TRAP)), ...d.clicks.drop(1, d.badFood));
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.waitUntilOn(SOLO_BAD_FOOD);
  yield* d.drop(1, d.badFood);
  yield* d.waitUntilOn(SOLO_GOOD_FOOD);
  yield* d.dropAndWalk(1, NORTH_OF_TRAP_FOOD, yield* d.hearCall());
  yield* d.waitUntilOn(NORTH_OF_TRAP_FOOD);
  yield* d.send(d.clicks.ctrl(d.clicks.walk(SOUTH_WEST_OF_TRAP)));
  for (const { at, count } of SOLO_TRAP_FOOD) {
    yield* d.waitUntilOn(at);
    yield* d.drop(count, yield* d.hearCall());
  }
  yield* d.waitUntilOn(SOUTH_WEST_OF_TRAP);
  const food = yield* d.hearCall();
  yield* d.send(...d.clicks.drop(1, d.badFood), ...d.clicks.drop(1, food), d.clicks.walk(SOLO_BAD_FOOD));
  yield* d.waitUntilTime(OFF_BAD_FOOD);
  yield* d.startWalking(WEST_BUMP);
  yield* d.waitUntilTime(TO_LOGS_SIDE);
  yield* d.startWalking(tile(WEST_BUMP.x, WEST_BUMP.y - 1));
  yield* d.waitUntilTime(TO_SOLO_LOGS);
  yield* d.take(EAST_LOGS, "logs");
  yield* d.waitUntilTime(TO_CAVE);
  yield* d.startWalking(BY_THE_CAVE);
  yield* d.waitUntilTime(TO_FIRST_BLOCK);
  yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
  yield* d.waitUntilTime(RESERVE_BLOCKS[0]!);
  yield* d.walkTo(SOLO_GOOD_FOOD);
  yield* d.dropAndWalk(1, WEST_OF_RUNNER_SPAWN, yield* d.hearCall());
  yield* d.waitUntilOn(WEST_OF_RUNNER_SPAWN);
  yield* d.waitUntilTime(RESERVE_BLOCKS[1]!);
  if ((yield* d.firstMovementOf(3)) === "west") {
    yield* d.startWalking(AROUND_WEST_RESERVE);
    yield* d.waitUntilTime(AROUND_UNTIL);
  }
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntilTime(SOLO_REPAIR);
  yield* d.waitUntil(() => runnersDown(d) >= 2, Infinity);
  yield* d.repair("east");
  yield* d.waitUntilTime(TO_LAST_FOOD);
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  yield* d.dropAndWalk(1, EAST_TRAP, yield* d.hearCall());
}

// dying or dead runners, trap charges update a tick or two later
function runnersDown(d: DefenderApi): number {
  return d.game.runnersTotal - d.game.runnersLeft;
}

// Fix for "e e". E 6s runner gets food on the reverse trail before it targets, and nw of trap in case it gets bumped. E
// 12s runner gets food west of trap. Reserves then spawn on time.
const FIXED_MAINSTACK_FOOD = 2;
// 3n of cannon
const REVERSE_TRAIL = tile(40, 38);

function* leadFirstRunner(d: DefenderApi): ScriptSteps {
  yield* d.dropOnArrival(FIXED_MAINSTACK_FOOD, REVERSE_TRAIL);
  yield* d.dropOnArrival(1);
  // runners target the newest food in a zone, so wait for it to target before dropping nw of trap
  yield* d.waitUntil(() => d.game.runner(1)?.target !== null, Infinity);
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1);
  if (east(yield* d.firstMovementOf(2))) {
    yield* d.startWalking(WEST_OF_TRAP);
    yield* d.dropOnArrival(1);
  }
}

const MAINSTACK_FOOD = 4;
// lose the 12s healer here if 6s runner is s or blocked w, wait at least this long
const LOSE_TWELVE = tile(39, 43);
const LOSE_TWELVE_UNTIL = 13.8;
// bump an e or blocked w 6s runner for 1t, same as W2 eggless
const BUMP_EAST = tile(37, 45);
const EAST_BUMPED = 13.8;
const BUMP_WEST = SHIR_MAINSTACK;
const WEST_BUMPED = 15.0;

function* bumpFirstRunner(d: DefenderApi, first: Direction | null): ScriptSteps {
  if (first === "east") {
    yield* d.dropOnArrival(MAINSTACK_FOOD, BUMP_EAST);
    yield* d.waitUntilTime(EAST_BUMPED);
    return;
  }
  yield* d.dropOnArrival(MAINSTACK_FOOD, LOSE_TWELVE);
  // leaving sooner would bump a s first runner
  yield* d.waitUntilTime(LOSE_TWELVE_UNTIL);
  if (first === "west") {
    yield* d.startWalking(BUMP_WEST);
    yield* d.waitUntilTime(WEST_BUMPED);
  } else {
    yield* loseTwelve(d);
  }
}

const TWELVE = 2;

// wait for the 12s healer to spray you, if it's on you
function* loseTwelve(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => {
    const twelve = d.game.healer(TWELVE);
    return twelve === undefined || !followsMe(d, twelve);
  }, Infinity);
}

// a bumped first runner goes for trap food and leaves the reverse trail food behind
function* pickUpReverseTrailFood(d: DefenderApi): ScriptSteps {
  const targetsIt = () => {
    const target = d.game.runner(1)?.target;
    return target !== undefined && target !== null && sameTile(target.tile, REVERSE_TRAIL);
  };
  yield* d.waitUntil(() => !targetsIt(), Infinity);
  const food = d.game.groundAt(REVERSE_TRAIL).find(({ kind }) => kind === d.heard);
  if (food !== undefined) {
    yield* d.take(REVERSE_TRAIL, food.kind);
  }
}

const FIXED_TO_TRAP = 23.4;

// north of cannon, stays clear of a 12s runner going west of trap
function* backAfterFix(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_CANNON);
  yield* d.waitUntilTime(FIXED_TO_TRAP);
  yield* d.walkTo(NORTH_OF_TRAP);
}

// back from logs: go by the healer cave if 12s runner is s, otherwise north of cannon
const BY_HEALER_CAVE = tile(42, 44);
// walking straight there would phase the healer on (40,46)
const SOUTH_OF_CAVE = tile(39, 45);
const BY_HEALER_CAVE_UNTIL = 24.0;
const EAST_OF_CANNON = tile(45, 36);
const NORTH_OF_CANNON_UNTIL = 19.8;
const EAST_OF_CANNON_UNTIL = 22.2;

function* backToTrap(d: DefenderApi, second: Direction | null): ScriptSteps {
  if (east(second)) {
    yield* d.startWalking(NORTH_OF_CANNON);
    yield* d.waitUntilTime(NORTH_OF_CANNON_UNTIL);
    yield* d.startWalking(EAST_OF_CANNON);
    yield* d.waitUntilTime(EAST_OF_CANNON_UNTIL);
  } else {
    yield* d.walkTo(SOUTH_OF_CAVE);
    yield* d.startWalking(BY_HEALER_CAVE);
    yield* d.waitUntilTime(BY_HEALER_CAVE_UNTIL);
  }
  yield* d.walkTo(NORTH_OF_TRAP);
}

const STEP_OFF = tile(EAST_TRAP.x, EAST_TRAP.y - 2);
// Multi step off time, after the 4th runner spawns. Main's shrink on s s makes that spawn early, mind shield on e e
// makes it a tick late.
const STEP_OFF_AFTER_SPAWN = 12.0;

// 1 food for the 3rd runner. Stand on it until you see the 4th's move. If it's also e, hold until the step off so both
// die together.
function* foodSouthWestOfTrap(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(SOUTH_WEST_OF_TRAP);
  yield* d.drop(1, yield* d.hearCall());
  if (east(yield* d.firstMovementOf(4))) {
    const spawnedOn = (d.game.runner(4) ?? d.game.lastSeenRunner(4)?.runner)!.spawnedOn;
    yield* d.waitUntilTime(waveSeconds(spawnedOn) + STEP_OFF_AFTER_SPAWN);
  }
  yield* d.startWalking(STEP_OFF);
}
