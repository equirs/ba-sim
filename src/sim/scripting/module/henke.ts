import type { DefenderApi, ScriptSteps, Tile } from "./api";
import { tile } from "./tile";
import { HENKE_MAINSTACK, HENKE_TRAIL, NORTH_WEST_OF_TRAP } from "./tiles";

// the west runner recovery drops food east of the trail, then waits north-west of it
export const RECOVERY_FOOD = tile(HENKE_TRAIL.x + 1, HENKE_TRAIL.y);
const RECOVERY_WAIT = tile(RECOVERY_FOOD.x - 1, RECOVERY_FOOD.y + 1);

export interface HenkeFood {
  readonly trap: number;
  readonly mainstack: number;
}

const DEFAULT_FOOD: HenkeFood = { trap: 4, mainstack: 3 };

/**
 * Stocks, then drops trap food north-west of the trap, a bad trail and the Henke mainstack. The mainstack drop walks
 * on to the next tile in the same tick, if there is one by then.
 */
export function* henkeSetUp(d: DefenderApi, next: () => Tile | null = () => null, food = DEFAULT_FOOD): ScriptSteps {
  yield* d.stock();
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropCallOnArrival(food.trap, () => HENKE_MAINSTACK);
  yield* d.dropBadOn(HENKE_TRAIL);
  yield* d.dropCallOnArrival(food.mainstack, next);
}

/**
 * Recovers an unblocked first west runner, which would otherwise die late: drops food for it east of the trail, then
 * steps north-west to bump it. The runner then eats that food and the trap food right after, dying around 24.0.
 */
export function* recoverWestRunner(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(RECOVERY_FOOD);
  yield* d.dropCallOnArrival(1, () => RECOVERY_WAIT);
  d.note("recovery food landed");
  yield* d.walkTo(RECOVERY_WAIT);
  yield* d.waitUntilTime(16.8);
}
