import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { followsMe } from "../penance/healer-targets";

// A following healer this close can reach a tile beside the player before a run click lands, and spray them, which
// drops its lure. It steps before the player on the tick the click applies.
const KITE_NEAR = 3;
// a run that passes this close to the healer could still end beside it
const PASS_GAP = 2;
// a destination this far from the healer keeps the player clear for a few ticks
const CLEAR_AHEAD = 4;

/**
 * Returns the tile to run to that keeps the healer following the player off the tiles beside them, or null for no
 * click. The healer walks a tile a tick and the player runs two, so a run to the tile farthest from it, along a path that
 * passes clear of it, keeps the lure. Null while the healer is farther off, or the player already runs clear of it.
 *
 * @example
 * ```ts
 * const area = [tile(40, 28), tile(32, 28), tile(36, 22)];
 * const away = kiteAway(d, d.game.healer(6), area);
 * if (away !== null) {
 *   yield* d.send(d.clicks.walk(away));
 * }
 * ```
 *
 * @category Luring healers
 */
export function kiteAway(p: PlayerApi, healer: HealerView | undefined, area: readonly Tile[]): Tile | null {
  if (healer === undefined || healer.dying || !followsMe(p, healer)) {
    return null;
  }
  const from = healer.position;
  const heading = p.me.destination;
  const runningClear = heading !== null && chebyshev(heading, from) >= CLEAR_AHEAD;
  if (chebyshev(from, p.me.position) > KITE_NEAR || runningClear) {
    return null;
  }
  const clearPath = (to: Tile) => {
    const steps = p.previewSteps(p.clicks.walk(to));
    return steps.length > 0 && steps.every((step) => chebyshev(step, from) >= PASS_GAP);
  };
  const farthest = [...area].sort(
    (a, b) => chebyshev(b, from) - chebyshev(a, from) || chebyshev(a, p.me.position) - chebyshev(b, p.me.position),
  );
  return farthest.find(clearPath) ?? null;
}
