import type { Rng } from "./rng";

/** Returns the first call of a wave, any food with equal odds. */
export function firstCall<T>(rng: Rng, foods: readonly T[]): T {
  return foods[rng.nextInt(foods.length)]!;
}

/** Returns the next call, one of the two foods that aren't the current call. */
export function nextCall<T>(current: T, rng: Rng, foods: readonly T[]): T {
  const others = foods.filter((food) => food !== current);
  return others[rng.nextInt(others.length)]!;
}
