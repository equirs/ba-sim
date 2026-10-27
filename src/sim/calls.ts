import { FOODS, type Food } from "./items";
import type { Rng } from "./rng";

/** Returns the first call of a wave, any food with equal odds. */
export function firstCall(rng: Rng): Food {
  return FOODS[rng.nextInt(FOODS.length)]!;
}

/** Returns the next call, one of the two foods that aren't the current call. */
export function nextCall(current: Food, rng: Rng): Food {
  const others = FOODS.filter((food) => food !== current);
  return others[rng.nextInt(others.length)]!;
}
