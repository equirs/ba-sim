import { defenderScript, tile, type DefenderApi, type Direction, type ScriptSteps } from "ba-sim";
import { sameTile, waveSeconds } from "ba-sim/utils/basics";
import { collectorBlocksWest } from "ba-sim/utils/defender";
import { followsMe } from "ba-sim/utils/penance";
import {
  EAST_LOGS,
  EAST_TRAP,
  HENKE_MAINSTACK,
  HENKE_TRAIL,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  SOUTH_WEST_OF_TRAP,
  WEST_OF_RUNNER_SPAWN,
} from "ba-sim/tiles";

// by perm: s s e e and e e e e
const TRAP_FOOD = 4;
const MAINSTACK_FOOD = 4;
// where the defender loses the 12s healer after a south or blocked west 6s runner, and until when at least
const LOSE_TWELVE = tile(39, 43);
const LOSE_TWELVE_UNTIL = 13.8;
// an east or blocked west 6s runner gets bumped for a tick on its way to the trap, as in W2 eggless
const BUMP_EAST = tile(37, 45);
const EAST_BUMPED = 13.8;
const BUMP_WEST = SHIR_MAINSTACK;
const WEST_BUMPED = 15.0;
const TWELVE = 2;
// back from the logs, the north side by the healer cave for a south 12s runner, else north of the cannon
const BY_HEALER_CAVE = tile(42, 44);
// on the way there, since a straight walk phases the healer player on (40,46)
const SOUTH_OF_CAVE = tile(39, 45);
const BY_HEALER_CAVE_UNTIL = 24.0;
const NORTH_OF_CANNON = tile(38, 36);
const EAST_OF_CANNON = tile(45, 36);
const NORTH_OF_CANNON_UNTIL = 19.8;
const EAST_OF_CANNON_UNTIL = 22.2;
const STEP_OFF = tile(EAST_TRAP.x, EAST_TRAP.y - 2);
// the multikill's step off the south-west food, after the 4th runner spawns. The main's shrink on s s makes that spawn
// early, and the mind shield on e e makes it a tick late
const STEP_OFF_AFTER_SPAWN = 12.0;

// Fixes "e e". An east 6s runner gets food on the reverse trail before it targets, and food north-west of the trap in
// case it gets bumped. An east 12s runner gets food west of the trap. Reserves then spawn on time.
const FIXED_MAINSTACK_FOOD = 2;
// 3 north of the cannon
const REVERSE_TRAIL = tile(40, 38);
const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
const FIXED_TO_TRAP = 23.4;

// Plays solo for an idle collector, which gets the runners of any perm on time. It drops no trap food on the way down,
// and the main doesn't stall the reserves.
const SOLO_DECISION = 6.0;
const SOLO_BAD_FOOD = tile(39, 40);
const SOLO_GOOD_FOOD = tile(41, 38);
const NORTH_OF_TRAP_FOOD = tile(NORTH_WEST_OF_TRAP.x, NORTH_WEST_OF_TRAP.y + 1);
// the trap food drops, one tile a tick on a ctrl-click walk, then 1 more with bad food south-west of the trap
const SOLO_TRAP_FOOD = [
  { at: NORTH_WEST_OF_TRAP, count: 3 },
  { at: WEST_OF_TRAP, count: 2 },
];
// the defender stands on the bad food until here, so a runner heading for it can't eat it
const OFF_BAD_FOOD = 18.0;
// bumps an unblocked west 12s runner
const WEST_BUMP = tile(33, 46);
const TO_LOGS_SIDE = 19.8;
const TO_SOLO_LOGS = 20.4;
const BY_THE_CAVE = tile(39, 46);
const TO_CAVE = 22.2;
const TO_FIRST_BLOCK = 25.2;
// the 24s and 30s runners are blocked from the west side on these ticks
const RESERVE_BLOCKS = [26.4, 32.4];
// back to the trap around a west 24s runner, which a straight walk would bump
const AROUND_WEST_RESERVE = tile(43, 39);
const AROUND_UNTIL = 34.8;
const SOLO_REPAIR = 36.0;
const TO_LAST_FOOD = 39.6;

// a blocked west counts as east
const east = (direction: Direction | null) => direction !== null && direction !== "south";

/**
 * Wave 3 without egg strats. Trap food that both first runners reach unblocked, then Henke's mainstack. Bumps an east or
 * blocked west 6s runner. Unless it's east, first waits for the 12s healer to spray them. Takes logs and
 * returns to the trap off the runners' paths. Calls "e e" when both first runners went east. Repairs once two runners
 * die. An east 3rd runner gets 1 food south-west of the trap, and an east 4th too is multikilled from it. "Fix e e"
 * leads an east first runner to the trap instead of bumping it, and calls "e e fixed" so the main doesn't stall the
 * reserves.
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
    // standing on the mainstack early can block a south first runner for a tick, which does no harm
    yield* d.dropOnArrival(TRAP_FOOD, HENKE_MAINSTACK);
    yield* d.waitUntil(() => d.me.position.x <= HENKE_TRAIL.x);
    yield* d.drop(1, d.badFood);
    const first = yield* d.firstMovementOf(1);
    const fixes = fixEE && east(first);
    yield* fixes ? leadFirstRunner(d) : bumpFirstRunner(d, first);
    yield* d.take(EAST_LOGS, "logs");
    const second = yield* d.firstMovementOf(2);
    if (east(first) && east(second)) {
      // the main's cue for the mind shield, or to skip it
      d.chat(fixes ? "e e fixed" : "e e");
    }
    if (fixes) {
      yield* pickUpReverseTrailFood(d);
    }
    yield* fixes && east(second) ? backAfterFix(d) : backToTrap(d, second);
    // a repair before two runners die would be used up by them
    yield* d.waitUntil(() => runnersDown(d) >= 2, Infinity);
    yield* d.repair("east");
    if (east(yield* d.firstMovementOf(3))) {
      yield* foodSouthWestOfTrap(d);
    }
  },
});

function* solo(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(HENKE_MAINSTACK);
  // a step off at a walk lands the bad food on the mainstack
  yield* d.send(d.clicks.ctrl(d.clicks.walk(SOUTH_WEST_OF_TRAP)), ...d.clicks.drop(d.badFood));
  yield* d.send(d.clicks.walk(NORTH_WEST_OF_TRAP));
  yield* d.waitUntilOn(SOLO_BAD_FOOD);
  yield* d.send(...d.clicks.drop(d.badFood));
  yield* d.waitUntilOn(SOLO_GOOD_FOOD);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(NORTH_OF_TRAP_FOOD));
  yield* d.waitUntilOn(NORTH_OF_TRAP_FOOD);
  yield* d.send(d.clicks.ctrl(d.clicks.walk(SOUTH_WEST_OF_TRAP)));
  for (const { at, count } of SOLO_TRAP_FOOD) {
    yield* d.waitUntilOn(at);
    yield* d.send(...d.clicks.drop(yield* d.hearCall(), count));
  }
  yield* d.waitUntilOn(SOUTH_WEST_OF_TRAP);
  const food = yield* d.hearCall();
  yield* d.send(...d.clicks.drop(d.badFood), ...d.clicks.drop(food), d.clicks.walk(SOLO_BAD_FOOD));
  yield* d.waitUntilTime(OFF_BAD_FOOD);
  yield* d.send(d.clicks.walk(WEST_BUMP));
  yield* d.waitUntilTime(TO_LOGS_SIDE);
  yield* d.send(d.clicks.walk(tile(WEST_BUMP.x, WEST_BUMP.y - 1)));
  yield* d.waitUntilTime(TO_SOLO_LOGS);
  yield* d.take(EAST_LOGS, "logs");
  yield* d.waitUntilTime(TO_CAVE);
  yield* d.send(d.clicks.walk(BY_THE_CAVE));
  yield* d.waitUntilTime(TO_FIRST_BLOCK);
  yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
  yield* d.waitUntilTime(RESERVE_BLOCKS[0]!);
  yield* d.walkTo(SOLO_GOOD_FOOD);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(WEST_OF_RUNNER_SPAWN));
  yield* d.waitUntilOn(WEST_OF_RUNNER_SPAWN);
  yield* d.waitUntilTime(RESERVE_BLOCKS[1]!);
  if ((yield* d.firstMovementOf(3)) === "west") {
    yield* d.send(d.clicks.walk(AROUND_WEST_RESERVE));
    yield* d.waitUntilTime(AROUND_UNTIL);
  }
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntilTime(SOLO_REPAIR);
  // a repair before two runners die would be used up by them
  yield* d.waitUntil(() => runnersDown(d) >= 2, Infinity);
  yield* d.repair("east");
  yield* d.waitUntilTime(TO_LAST_FOOD);
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(EAST_TRAP));
}

function* bumpFirstRunner(d: DefenderApi, first: Direction | null): ScriptSteps {
  if (first === "east") {
    yield* d.dropOnArrival(MAINSTACK_FOOD, BUMP_EAST);
    yield* d.waitUntilTime(EAST_BUMPED);
    return;
  }
  yield* d.dropOnArrival(MAINSTACK_FOOD, LOSE_TWELVE);
  // leaving sooner would bump a south first runner
  yield* d.waitUntilTime(LOSE_TWELVE_UNTIL);
  if (first === "west") {
    yield* d.startWalking(BUMP_WEST);
    yield* d.waitUntilTime(WEST_BUMPED);
  } else {
    yield* loseTwelve(d);
  }
}

// waits for the 12s healer to spray the defender, if it went to them
function* loseTwelve(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => {
    const twelve = d.game.healer(TWELVE);
    return twelve === undefined || !followsMe(d, twelve);
  }, Infinity);
}

function* leadFirstRunner(d: DefenderApi): ScriptSteps {
  yield* d.dropOnArrival(FIXED_MAINSTACK_FOOD, REVERSE_TRAIL);
  yield* d.dropOnArrival(1);
  // a runner targets the newest food it sees in a zone, so the food north-west of the trap waits for its search
  yield* d.waitUntil(() => d.game.runner(1)?.target !== null, Infinity);
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1);
  if (east(yield* d.firstMovementOf(2))) {
    yield* d.startWalking(WEST_OF_TRAP);
    yield* d.dropOnArrival(1);
  }
}

// a bumped first runner retargets the trap food and leaves the reverse trail food for later runners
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

// north of the cannon, off the way of a 12s runner going for the food west of the trap
function* backAfterFix(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_CANNON);
  yield* d.waitUntilTime(FIXED_TO_TRAP);
  yield* d.walkTo(NORTH_OF_TRAP);
}

// the runners that died or are dying, which the trap counts a tick or two later
function runnersDown(d: DefenderApi): number {
  return d.game.runnersTotal - d.game.runnersLeft;
}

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

// 1 food for the 3rd runner. The defender stands on it until the 4th runner's way is known, and then until the step-off
// if it's east too, so both die together
function* foodSouthWestOfTrap(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(SOUTH_WEST_OF_TRAP);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()));
  if (east(yield* d.firstMovementOf(4))) {
    const spawnedOn = (d.game.runner(4) ?? d.game.lastSeenRunner(4)?.runner)!.spawnedOn;
    yield* d.waitUntilTime(waveSeconds(spawnedOn) + STEP_OFF_AFTER_SPAWN);
  }
  yield* d.send(d.clicks.walk(STEP_OFF));
}
