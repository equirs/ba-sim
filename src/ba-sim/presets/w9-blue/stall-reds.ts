import type { HealerApi, HealerView } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { EAST_LAUNCHER } from "../../tiles";
import { launcherTarget } from "../../utils/cannon/launcher-target";

/**
 * Returns how much damage reds do to a healer each tick during the stall: ones in the air, then shots still to come
 * until it ends. They hit whoever is nearest to the launcher, or the 8th once it stops north of the cannon.
 * Use as a spam's egg damage.
 */
export function stallReds(h: HealerApi): (healer: HealerView, tick: number) => number {
  return (healer, tick) => flyingAt(healer, tick) + unfiredReds(h, healer, tick);
}

function flyingAt(healer: HealerView, tick: number): number {
  return healer.eggHits.filter(({ landsOn }) => landsOn === tick).reduce((sum, { damage }) => sum + damage, 0);
}

// 3 shooters, a red each every 5 ticks for 3 damage, as damage per tick. 3/4 of the max fit 120 bad blue sims best
// (half went for 87.0 when 84.0 was doable).
const STALL_RED_DAMAGE = 1.35;
// 8th stops here north of the cannon, nearest to the launcher
const EIGHTH_STOP = tile(42, 36);

// reds that haven't been shot yet, they land after the ones in the air
function unfiredReds(h: HealerApi, healer: HealerView, tick: number): number {
  if (tick <= lastLanding(h) || tick >= (h.game.stallEndsOn ?? 0)) {
    return 0;
  }
  const eighth = h.game.healers.find(({ id, dying }) => id === h.game.healersTotal && !dying);
  const eighthArrives = eighth === undefined ? Infinity : h.game.tick + chebyshev(eighth.position, EIGHTH_STOP);
  const hit = healer.id === h.game.healersTotal ? tick >= eighthArrives : tick < eighthArrives && isTarget(h, healer);
  return hit ? STALL_RED_DAMAGE : 0;
}

// when the last egg in the air lands, or now if there aren't any
function lastLanding(h: HealerApi): number {
  const landings = h.game.healers.flatMap(({ eggHits }) => eggHits.map(({ landsOn }) => landsOn));
  return Math.max(h.game.tick, ...landings);
}

function isTarget(h: HealerApi, healer: HealerView): boolean {
  return launcherTarget(h, EAST_LAUNCHER)?.id === healer.id;
}

/** Returns whether reds are in the air toward it or will be next, so its food can wait. */
export function redsComing(h: HealerApi, healer: HealerView): boolean {
  const next = h.game.tick + 1;
  return healer.eggHits.some(({ landsOn }) => landsOn >= next) || unfiredReds(h, healer, lastLanding(h) + 1) > 0;
}
