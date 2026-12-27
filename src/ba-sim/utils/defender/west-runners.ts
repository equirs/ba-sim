import type { DefenderApi, PlayerApi, ScriptSteps } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { HENKE_TRAIL, RUNNER_SPAWN } from "../../tiles";
import { holdTile } from "../movement/phasing";

// a collector this close to the runner spawn when the trap food is down blocks the west runners
const COLLECTOR_BLOCKING = 15;

/**
 * Returns whether the collector is close enough to the runner spawn to block west runners, unlike e.g. an idle one at
 * the start.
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
// clear of the runners' paths, for stepping off and back on when a teammate phases the defender
const BESIDE_RECOVERY_WAIT = tile(RECOVERY_WAIT.x, RECOVERY_WAIT.y + 1);
const RECOVERY_UNTIL = 16.8;

/**
 * Plays Henke's west runner relure for a first west runner that nobody blocked, which would otherwise die late. Drops
 * food for it east of the trail, then steps north-west to bump it. The runner eats that food and then the trap food,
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
