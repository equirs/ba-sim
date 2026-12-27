import { barHitpoints } from "../../sim/penance/healers/healer";

/** A poisoned food's hit. */
export const FOOD_DAMAGE = 4;
// healers regenerate a hitpoint this often from the tick after their spawn
const REGEN_INTERVAL = 100;

/** Returns whether a healer spawned on the tick regenerates on the other, as a player can count. */
export function regenerates(spawnedOn: number, tick: number): boolean {
  const from = spawnedOn + 1;
  return tick > from && (tick - from) % REGEN_INTERVAL === 0;
}

/** The hitpoints a player can tell a healer has, from its health bars and the splats seen since. */
export interface HealthRange {
  readonly low: number;
  readonly high: number;
}

/** Returns the hitpoints that show the health bar's reading. */
export function barRange(shown: number, maxHitpoints: number): HealthRange {
  let low = shown;
  let high = shown;
  while (low > 1 && barHitpoints(low - 1, maxHitpoints) === shown) {
    low--;
  }
  while (high < maxHitpoints && barHitpoints(high + 1, maxHitpoints) === shown) {
    high++;
  }
  return { low, high };
}

/** Returns the range after the damage, which is negative for regeneration. Hitpoints stay at 0, e.g. on a zombie. */
export function afterDamage({ low, high }: HealthRange, damage: number, maxHitpoints: number): HealthRange {
  const clamp = (hitpoints: number) => Math.max(0, Math.min(hitpoints - damage, maxHitpoints));
  return { low: clamp(low), high: clamp(high) };
}

/** Returns the hitpoints that fit both ranges, or the newer reading alone when none do, e.g. after a missed splat. */
export function narrowed(range: HealthRange | null, reading: HealthRange): HealthRange {
  if (range === null) {
    return reading;
  }
  const low = Math.max(range.low, reading.low);
  const high = Math.min(range.high, reading.high);
  return low <= high ? { low, high } : reading;
}

/** Returns the hitpoints the player goes by. */
export function likeliest({ low, high }: HealthRange): number {
  return Math.ceil((low + high) / 2);
}
