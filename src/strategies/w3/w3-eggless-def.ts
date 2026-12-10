import { defenderScript, tile, type DefenderApi, type Direction, type ScriptSteps } from "ba-sim";
import { EAST_LOGS, EAST_TRAP, HENKE_MAINSTACK, NORTH_OF_TRAP, NORTH_WEST_OF_TRAP } from "ba-sim/tiles";

// from the user's recordings (s s e e and e e e e)
const TRAP_FOOD = 4;
const MAINSTACK_FOOD = 4;
const TRAP_FOOD_DROP = 7.8;
const TO_MAINSTACK = 9.6;
const BAD_FOOD_DROP = 11.4;
const MAINSTACK_DROP = 12.0;
const LEAVE_MAINSTACK = 12.6;
const TO_LOGS = 13.8;
// an east or blocked west 6s runner gets bumped for a tick on its way to the trap, as in W2 eggless
const BUMP_EAST = tile(37, 45);
const BUMP_WEST = tile(33, 45);
const SOUTH_OF_MAINSTACK = tile(38, 43);
// back from the logs, the north side by the healer cave for a south 12s runner, else north of the cannon (user)
const BY_HEALER_CAVE = tile(42, 44);
const BY_HEALER_CAVE_UNTIL = 24.0;
const NORTH_OF_CANNON = tile(38, 36);
const EAST_OF_CANNON = tile(45, 36);
const NORTH_OF_CANNON_UNTIL = 19.8;
const EAST_OF_CANNON_UNTIL = 22.2;
const SOUTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y - 1);
const STEP_OFF = tile(EAST_TRAP.x, EAST_TRAP.y - 2);
// the multikill's step off the south-west food: the main's shrink forces early runners on s s, and the mind shield
// moves the reserves a tick later on e e (user)
const STEP_OFF_AT = { forced: 37.8, shielded: 42.6, usual: 42.0 };

// a blocked west counts as east
const east = (direction: Direction | null) => direction !== null && direction !== "south";

/**
 * Wave 3 without egg strats. Trap food that both first runners reach unblocked, then Henke's mainstack. Bumps an east or
 * blocked west 6s runner, takes logs and returns to the trap off the runners' paths. Repairs once two runners die. An
 * east 3rd runner gets 1 food south-west of the trap, and an east 4th too is multikilled from it.
 */
export default defenderScript({
  id: "w3-eggless-def",
  name: "W3 Eggless def",
  role: "defender",
  waves: [3],
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    // runner 1 is blocked if the defender stands on Henke's mainstack too early (user)
    yield* d.waitUntilTime(TRAP_FOOD_DROP);
    const firstCall = yield* d.hearCall();
    yield* d.send(...d.clicks.drop(firstCall, TRAP_FOOD));
    yield* d.waitUntilTime(TO_MAINSTACK);
    yield* d.send(d.clicks.walk(HENKE_MAINSTACK));
    yield* d.waitUntilTime(BAD_FOOD_DROP);
    yield* d.send(...d.clicks.drop(d.badFood));
    yield* d.waitUntilTime(MAINSTACK_DROP);
    yield* d.send(...d.clicks.drop(firstCall, MAINSTACK_FOOD));
    const first = yield* d.firstMovementOf(1);
    yield* d.waitUntilTime(LEAVE_MAINSTACK);
    yield* d.send(d.clicks.walk(first === "east" ? BUMP_EAST : first === "west" ? BUMP_WEST : SOUTH_OF_MAINSTACK));
    yield* d.waitUntilTime(TO_LOGS);
    yield* d.take(EAST_LOGS, "logs");
    const second = yield* d.firstMovementOf(2);
    yield* backToTrap(d, second);
    // a repair before two runners die would be used up by them (user)
    yield* d.waitUntil(() => runnersDown(d) >= 2, Infinity);
    yield* d.repair("east");
    if (east(yield* d.firstMovementOf(3))) {
      yield* foodSouthWestOfTrap(d, stepOffTime(first, second));
    }
  },
});

// the runners that died or are dying, which the trap counts a tick or two later
function runnersDown(d: DefenderApi): number {
  const dying = d.game.runners.filter(({ dying, deathCounted }) => dying && !deathCounted).length;
  return d.game.runnersKilled + dying;
}

function* backToTrap(d: DefenderApi, second: Direction | null): ScriptSteps {
  if (east(second)) {
    yield* d.startWalking(NORTH_OF_CANNON);
    yield* d.waitUntilTime(NORTH_OF_CANNON_UNTIL);
    yield* d.startWalking(EAST_OF_CANNON);
    yield* d.waitUntilTime(EAST_OF_CANNON_UNTIL);
  } else {
    yield* d.startWalking(BY_HEALER_CAVE);
    yield* d.waitUntilTime(BY_HEALER_CAVE_UNTIL);
  }
  yield* d.walkTo(NORTH_OF_TRAP);
}

function stepOffTime(first: Direction | null, second: Direction | null): number {
  if (first === "south" && second === "south") {
    return STEP_OFF_AT.forced;
  }
  return east(first) && east(second) ? STEP_OFF_AT.shielded : STEP_OFF_AT.usual;
}

// 1 food for the 3rd runner. The defender stands on it until the 4th runner's way is known, and then until the step-off
// if it's east too, so both die together
function* foodSouthWestOfTrap(d: DefenderApi, stepOffAt: number): ScriptSteps {
  yield* d.walkTo(SOUTH_WEST_OF_TRAP);
  yield* d.send(...d.clicks.drop(yield* d.hearCall()));
  if (east(yield* d.firstMovementOf(4))) {
    yield* d.waitUntilTime(stepOffAt);
  }
  yield* d.send(d.clicks.walk(STEP_OFF));
}
