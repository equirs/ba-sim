import type { PlayerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { FOOD_DAMAGE, POISON_INTERVAL, RED_DAMAGE } from "../../mechanics";

// how close to the healer player a healer has to be to get fed
const IN_REACH = 3;
const MOST_TICKS = 60;

interface Estimate {
  hitpoints: number;
  readonly poison: number;
  readonly nextHit: number;
  readonly inReach: boolean;
}

function estimates(p: PlayerApi): Estimate[] {
  const player = p.game.players("healer")[0]?.position;
  return p.game.healers
    .filter((healer) => !healer.dying)
    .map(({ estimatedHitpoints, poisonDamage, nextPoisonHit, position }) => ({
      hitpoints: estimatedHitpoints,
      poison: poisonDamage,
      nextHit: nextPoisonHit,
      inReach: player !== undefined && chebyshev(position, player) <= IN_REACH,
    }));
}

/**
 * Returns how many ticks until the healers die, judged by their health bars, up to 60. On each tick, poison hits and
 * deaths come first. Then one food lands if a healer is within 3 tiles of the healer player, so a healer killed by food
 * dies a tick later. `reds` gives the number of reds landing on each tick, which hit the healer with the most hitpoints
 * left.
 *
 * @category Poison and deaths
 */
export function ticksToKillHealers(p: PlayerApi, reds: ReadonlyMap<number, number> = new Map()): number {
  const healers = estimates(p);
  for (let ticks = 1; ticks < MOST_TICKS; ticks++) {
    const tick = p.game.tick + ticks;
    healers
      .filter(({ nextHit }) => nextHit <= tick && (tick - nextHit) % POISON_INTERVAL === 0)
      .forEach((healer) => (healer.hitpoints -= healer.poison));
    for (let red = 0; red < (reds.get(tick) ?? 0); red++) {
      const most = healers.reduce<Estimate | undefined>(
        (best, h) => (h.hitpoints > (best?.hitpoints ?? 0) ? h : best),
        undefined,
      );
      if (most !== undefined) {
        most.hitpoints -= RED_DAMAGE;
      }
    }
    const living = healers.filter(({ hitpoints }) => hitpoints > 0);
    if (living.length === 0) {
      return ticks;
    }
    const fed = living.find(({ inReach }) => inReach);
    if (fed !== undefined) {
      fed.hitpoints -= FOOD_DAMAGE;
    }
  }
  return MOST_TICKS;
}
