import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { followsMe } from "../penance/healer-targets";

// A healer this close that's following the player can reach them and spray before a run click lands, which loses the
// lure. It moves before the player on the tick the click applies.
const KITE_NEAR = 3;
// a run that passes this close to the healer could still end up beside it
const PASS_GAP = 2;
// a destination this far from the healer keeps the player safe for a few ticks
const CLEAR_AHEAD = 4;

/**
 * Returns the tile to run to that keeps a following healer from getting beside the player, or null for no click. The
 * healer walks 1 tile a tick and the player runs 2. This picks the tile in `area` farthest from the healer with a path
 * that stays clear of it. Returns null while the healer isn't close, or the player is already running clear of it.
 *
 * @example
 * ```ts
 * const area = [tile(40, 28), tile(32, 28), tile(36, 22)];
 * const away = kiteAway(d, d.game.healer(6), area);
 * if (away !== null) {
 *   yield* d.startWalking(away);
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
