import type { Rng } from "../rng";
import { rollsHit } from "./rolls";

/**
 * Returns the damage of Slice and Dice's four hits. Each swing rolls accuracy until one lands, and the swing that lands
 * first sets the split. Swings that missed before it splat last. Four misses still deal 2 damage two times in three.
 */
export function clawSpecDamage(rng: Rng, attackRoll: number, defenceRoll: number, maxHit: number): number[] {
  const first = [0, 1, 2, 3].find(() => rollsHit(rng, attackRoll, defenceRoll));
  const between = (min: number, max: number) => min + rng.nextInt(max - min + 1);
  switch (first) {
    case 0: {
      const hit = between(Math.floor(maxHit / 2), maxHit - 1);
      const second = Math.floor(hit / 2);
      return [hit, second, ...lastTwo(Math.floor(second / 2))];
    }
    case 1: {
      const hit = between(Math.floor((maxHit * 3) / 8), Math.floor((maxHit * 7) / 8));
      return [hit, ...lastTwo(Math.floor(hit / 2)), 0];
    }
    case 2:
      return [...lastTwo(between(Math.floor(maxHit / 4), Math.floor((maxHit * 3) / 4))), 0, 0];
    case 3:
      return [between(Math.floor(maxHit / 4), Math.floor((maxHit * 5) / 4)), 0, 0, 0];
    default:
      return missedSplit(rng);
  }
}

/** Returns Slice and Dice's best split: the first swing lands at the top of its range, and each after halves it. */
export function maxClawSpecDamage(maxHit: number): number[] {
  const hit = maxHit - 1;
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
