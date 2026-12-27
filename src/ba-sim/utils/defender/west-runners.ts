import type { DefenderApi, PlayerApi, ScriptSteps } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { HENKE_TRAIL, RUNNER_SPAWN } from "../../tiles";
import { holdTile } from "../movement/phasing";

// a collector this close to the runner spawn once the trap food is down blocks the west runners
const COLLECTOR_BLOCKING = 15;

/**
 * Returns whether the collector is close enough to the runner spawn to block west runners, e.g. not an idle one at the
 * start.
 *
 * @example
 * ```ts
 * const solo = !collectorBlocksWest(d);
 * ```
 *
 * @category West runners
 */
export function collectorBlocksWest(p: PlayerApi): boolean {
  const [collector] = p.game.players("collector");
  return collector !== undefined && chebyshev(collector.position, RUNNER_SPAWN) <= COLLECTOR_BLOCKING;
}

/**
 * Where Henke's west runner relure drops its food: east of the trail.
 *
 * @category West runners
 */
export const RECOVERY_FOOD = tile(HENKE_TRAIL.x + 1, HENKE_TRAIL.y);
// where the defender waits after the drop, north-west of the food
const RECOVERY_WAIT = tile(RECOVERY_FOOD.x - 1, RECOVERY_FOOD.y + 1);
// off the runners' ways, for stepping off and back when a teammate phases the defender
const BESIDE_RECOVERY_WAIT = tile(RECOVERY_WAIT.x, RECOVERY_WAIT.y + 1);
const RECOVERY_UNTIL = 16.8;

/**
 * Does Henke's west runner relure for an unblocked first west runner, which would otherwise die late: drops food for it
 * east of the trail, then steps north-west to bump it. The runner then eats that food and the trap food right after,
 * dying around 24.0.
 *
 * @example
 * ```ts
 * if ((yield* d.firstMovementOf(1)) === "west") {
 *   yield* recoverWestRunner(d);
 * }
 * ```
 *
 * @category West runners
 */
export function* recoverWestRunner(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(RECOVERY_FOOD);
  yield* d.dropOnArrival(1, RECOVERY_WAIT);
  d.note("recovery food landed");
  // a phased defender lets the runner through, and it hard crashes
  yield* holdTile(d, RECOVERY_WAIT, BESIDE_RECOVERY_WAIT, () => d.time >= RECOVERY_UNTIL);
}
