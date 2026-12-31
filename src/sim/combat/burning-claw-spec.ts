import type { Rng } from "../rng";
import { rollsHit } from "./rolls";
import { averageHits } from "./spec-odds";

/** Burning barrage's three hits and each hit's chance to burn. */
export interface BurningSpec {
  readonly hits: readonly number[];
  readonly burnChance: number;
}

// by the swing that lands first: the total's range in quarters of the max hit, its split, and burn chance
const LANDED = [
  { min: 3, max: 7, split: (total: number) => [quarter(total), quarter(total), Math.floor(total / 2)], burn: 0.15 },
  { min: 2, max: 6, split: (total: number) => shift(halves(total), [-1, -1, 2]), burn: 0.3 },
  { min: 1, max: 5, split: (total: number) => shift([0, 0, total], [1, 1, -2]), burn: 0.45 },
] as const;
// three misses deal 0, 1 or 2 at 20%, 40% and 40%, by a roll out of 5, and never burn
const MISSED = [0, 1, 1, 2, 2];

/**
 * Rolls Burning barrage. Up to three accuracy rolls run until one lands, and the first to land sets the total's range
 * and split. As stand-ins, a hit shifted below 0 stays at 0, and a full miss's damage shows on the first hit.
 */
export function burningClawSpecDamage(rng: Rng, attackRoll: number, defenceRoll: number, maxHit: number): BurningSpec {
  const first = LANDED.find(() => rollsHit(rng, attackRoll, defenceRoll));
  if (first === undefined) {
    return { hits: [missedDamage(rng), 0, 0], burnChance: 0 };
  }
  const min = Math.floor((maxHit * first.min) / 4);
  const total = min + rng.nextInt(Math.floor((maxHit * first.max) / 4) - min + 1);
  return { hits: first.split(total), burnChance: first.burn };
}

/** Returns Burning barrage's best roll: the first swing lands for 175% of the max hit. */
export function maxBurningClawSpecDamage(maxHit: number): BurningSpec {
  const best = LANDED[0];
  return { hits: best.split(Math.floor((maxHit * best.max) / 4)), burnChance: best.burn };
}

/** Returns the average damage of each of Burning barrage's hits, from the chance for a swing to land. */
export function averageBurningClawSpecDamage(chance: number, maxHit: number): number[] {
  const landed = LANDED.map(({ min, max, split }) => split(Math.round((maxHit * (min + max)) / 8)));
  const missed = MISSED.reduce((sum, damage) => sum + damage, 0) / MISSED.length;
  return averageHits(chance, landed, [missed, 0, 0]);
}

function quarter(total: number): number {
  return Math.floor(total / 4);
}

function halves(total: number): number[] {
  return [Math.floor(total / 2), Math.floor(total / 2), 0];
}

function shift(hits: readonly number[], by: readonly number[]): number[] {
  return hits.map((hit, i) => Math.max(hit + by[i]!, 0));
}

function missedDamage(rng: Rng): number {
  return MISSED[rng.nextInt(MISSED.length)]!;
}
