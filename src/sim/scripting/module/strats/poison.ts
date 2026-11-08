import type { HealerView } from "../core/api";

const FOOD_DAMAGE = 4;
const POISON_INTERVAL = 5;
const HITS_PER_POISON_LEVEL = 5;
const MOST_TICKS = 100;

/**
 * A healer's health bar and poison, as players can see them, to play forward. Poison drops a level every 5 hits, which
 * this counts from when it was made.
 */
export interface PoisonEstimate {
  hitpoints: number;
  poison: number;
  nextHit: number;
  hitsAtLevel: number;
}

export function poisonEstimate({ estimatedHitpoints, poisonDamage, nextPoisonHit }: HealerView): PoisonEstimate {
  return { hitpoints: estimatedHitpoints, poison: poisonDamage, nextHit: nextPoisonHit, hitsAtLevel: 0 };
}

/** Applies the estimate's poison hit due on the tick, if any. */
export function poisonHit(healer: PoisonEstimate, tick: number): void {
  if (healer.poison === 0 || tick < healer.nextHit) {
    return;
  }
  healer.hitpoints -= healer.poison;
  healer.nextHit = tick + POISON_INTERVAL;
  if (++healer.hitsAtLevel === HITS_PER_POISON_LEVEL) {
    healer.hitsAtLevel = 0;
    healer.poison--;
  }
}

/** Applies a food landing on the tick. Food starts the poison over, and keeps the timer of a healer still poisoned. */
export function feedEstimate(healer: PoisonEstimate, tick: number): void {
  if (healer.poison === 0 && tick >= healer.nextHit) {
    healer.nextHit = tick + POISON_INTERVAL;
  }
  healer.hitpoints -= FOOD_DAMAGE;
  healer.poison = FOOD_DAMAGE;
  healer.hitsAtLevel = 0;
}

/**
 * Returns the tick the healer dies on after `from`, with `damage` returning any other damage on each tick (e.g. eggs), or
 * `from` plus 100 ticks if it lives that long.
 */
export function deathTick(healer: PoisonEstimate, from: number, damage: (tick: number) => number = () => 0): number {
  const played = { ...healer };
  for (let tick = from + 1; tick <= from + MOST_TICKS; tick++) {
    poisonHit(played, tick);
    played.hitpoints -= damage(tick);
    if (played.hitpoints <= 0) {
      return tick;
    }
  }
  return from + MOST_TICKS;
}
