import type { Rng } from "../rng";
import { rollsHit } from "./rolls";
import { averageHits } from "./spec-odds";

// by the swing that lands first: the range its hit rolls from the max hit, and the split it sets
const LANDED = [
  { min: (max: number) => Math.floor(max / 2), max: (max: number) => max - 1, split: halveTwice },
  {
    min: (max: number) => Math.floor((max * 3) / 8),
    max: (max: number) => Math.floor((max * 7) / 8),
    split: (hit: number) => [hit, ...lastTwo(Math.floor(hit / 2)), 0],
  },
  {
    min: (max: number) => Math.floor(max / 4),
    max: (max: number) => Math.floor((max * 3) / 4),
    split: (hit: number) => [...lastTwo(hit), 0, 0],
  },
  {
    min: (max: number) => Math.floor(max / 4),
    max: (max: number) => Math.floor((max * 5) / 4),
    split: (hit: number) => [hit, 0, 0, 0],
  },
] as const;

/**
 * Returns the damage of Slice and Dice's four hits. Each swing rolls accuracy until one lands, and the swing that lands
 * first sets the split. Swings that missed before it splat last. Four misses still deal 2 damage two times in three.
 */
export function clawSpecDamage(rng: Rng, attackRoll: number, defenceRoll: number, maxHit: number): number[] {
  const first = LANDED.find(() => rollsHit(rng, attackRoll, defenceRoll));
  if (first === undefined) {
    return missedSplit(rng);
  }
  const min = first.min(maxHit);
  return first.split(min + rng.nextInt(first.max(maxHit) - min + 1));
}

/** Returns Slice and Dice's best split: the first swing lands at the top of its range, and each after halves it. */
export function maxClawSpecDamage(maxHit: number): number[] {
  return halveTwice(maxHit - 1);
}

/** Returns the average damage of each of Slice and Dice's hits, from the chance for a swing to land. */
export function averageClawSpecDamage(chance: number, maxHit: number): number[] {
  const landed = LANDED.map(({ min, max, split }) => split(Math.round((min(maxHit) + max(maxHit)) / 2)));
  return averageHits(chance, landed, [1 / 3, 1 / 3, 1 / 3, 1 / 3]);
}

function halveTwice(hit: number): number[] {
  const second = Math.floor(hit / 2);
  return [hit, second, ...lastTwo(Math.floor(second / 2))];
}

// the last hit that lands is one more than the one before
function lastTwo(hit: number): number[] {
  return [hit, hit + 1];
}

const MISS_SPLITS = [
  [1, 1, 0, 0],
  [0, 0, 1, 1],
  [1, 0, 1, 0],
  [0, 1, 0, 1],
];

function missedSplit(rng: Rng): number[] {
  return rng.nextInt(3) < 2 ? MISS_SPLITS[rng.nextInt(MISS_SPLITS.length)]! : [0, 0, 0, 0];
}
