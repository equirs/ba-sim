import { EAST_TRAP } from "../sim/arena-layout";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { ScriptSteps } from "../sim/scripting/script";
import { tile } from "../sim/tile";

/** The trap food tile north-west of the east trap. */
export const NORTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1);
export const HENKE_MAINSTACK = tile(36, 42);
/** A tile the defender runs over on the way from the trap food to the Henke mainstack. */
export const HENKE_TRAIL = tile(38, 40);
// the west runner recovery drops food east of the trail, then waits north-west of it
export const RECOVERY_FOOD = tile(HENKE_TRAIL.x + 1, HENKE_TRAIL.y);
const RECOVERY_WAIT = tile(RECOVERY_FOOD.x - 1, RECOVERY_FOOD.y + 1);

export interface HenkeFood {
  readonly trap: number;
  readonly mainstack: number;
}

/** Stocks, then drops trap food north-west of the trap, a bad trail and the Henke mainstack. */
export function* henkeSetUp(d: DefenderApi, food: HenkeFood = { trap: 4, mainstack: 3 }): ScriptSteps {
  yield* d.stock();
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropCallOnArrival(food.trap);
  yield* d.startWalking(HENKE_MAINSTACK);
  yield* d.dropBadOn(HENKE_TRAIL);
  yield* d.dropCallOnArrival(food.mainstack);
}

/**
 * Recovers an unblocked first west runner, which would otherwise die late: drops food for it east of the trail, then
 * steps north-west to bump it. The runner then eats that food and the trap food right after, dying around 24.0.
 */
export function* recoverWestRunner(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(RECOVERY_FOOD);
  yield* d.dropCallOnArrival(1);
  d.note("recovery food");
  yield* d.walkTo(RECOVERY_WAIT);
  yield* d.waitUntilTime(16.8);
}
