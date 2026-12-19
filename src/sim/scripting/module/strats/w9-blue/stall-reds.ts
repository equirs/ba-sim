import type { HealerApi, HealerView } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { EAST_LAUNCHER } from "../../tiles";
import { launcherTarget } from "../cannon/cannon-cues";

// the reds the 3 shooters fire through the cape's stall, a red of 3 each every 5 ticks, as damage a tick. Three
// quarters of what the shots could do fit 120 bad blue sims best (half went for 87.0 when 84.0 was doable).
const STALL_RED_DAMAGE = 1.35;
// where the 8th stops north of the cannon, nearest the launcher (recordings)
const EIGHTH_STOP = tile(42, 36);

/**
 * Returns the stall's reds on W9's healers as damage a tick: the reds the player sees flying at the healer, then until
 * the stall ends the shots not fired yet, on the healer nearest the launcher until the 8th walks up to its stop north
 * of the cannon, a tile a tick, and on the 8th from then. Pass it as a spam's egg damage.
 */
export function stallReds(h: HealerApi): (healer: HealerView, tick: number) => number {
  return (healer, tick) => flyingAt(healer, tick) + unfiredReds(h, healer, tick);
}

/** Returns whether reds fly at the healer, or the shots fired next go to it, so food on it can wait (user). */
export function redsComing(h: HealerApi, healer: HealerView): boolean {
  const next = h.game.tick + 1;
  return healer.eggHits.some(({ landsOn }) => landsOn >= next) || unfiredReds(h, healer, lastLanding(h) + 1) > 0;
}

function flyingAt(healer: HealerView, tick: number): number {
  return healer.eggHits.filter(({ landsOn }) => landsOn === tick).reduce((sum, { damage }) => sum + damage, 0);
}

// the reds of shots not fired yet, which land after the ones flying now
function unfiredReds(h: HealerApi, healer: HealerView, tick: number): number {
  if (tick <= lastLanding(h) || tick >= (h.game.stallEndsOn ?? 0)) {
    return 0;
  }
  const eighth = h.game.healers.find(({ id, dying }) => id === h.game.healersTotal && !dying);
  const eighthArrives = eighth === undefined ? Infinity : h.game.tick + chebyshev(eighth.position, EIGHTH_STOP);
  const hit = healer.id === h.game.healersTotal ? tick >= eighthArrives : tick < eighthArrives && isTarget(h, healer);
  return hit ? STALL_RED_DAMAGE : 0;
}

// the tick the last egg flying now lands, or the current tick
function lastLanding(h: HealerApi): number {
  const landings = h.game.healers.flatMap(({ eggHits }) => eggHits.map(({ landsOn }) => landsOn));
  return Math.max(h.game.tick, ...landings);
}

function isTarget(h: HealerApi, healer: HealerView): boolean {
  return launcherTarget(h, EAST_LAUNCHER)?.id === healer.id;
}
