import type { AttackerApi, Command, PotionKind, ScriptSteps } from "../../core/api";

// ranging first, since the first attacks are mostly shots
const BOTH_POTIONS: readonly PotionKind[] = ["divine-ranging", "divine-super-combat"];
// a drink within 3 ticks of the last does nothing
const POTION_DELAY = 3;
// the player moves for a tick before the first dose
const FIRST_DOSE_AFTER = 1;

/**
 * Runs the steps, drinking a dose of each potion on the way: divine ranging and then divine super combat by default.
 * Skips a potion the player holds no dose of, or whose boost already holds. A drink drops a queued interaction, so the
 * steps should only walk and switch gear, like a run-up.
 *
 * @example
 * ```ts
 * yield* drinkPotions(a, a.walkTo(tile(21, 31)));
 * ```
 *
 * @category Run-up
 */
export function* drinkPotions<T>(a: AttackerApi, steps: ScriptSteps<T>, potions = BOTH_POTIONS): ScriptSteps<T> {
  const left = potions.filter((potion) => a.me.boostTicks(potion) === 0 && drink(a, potion).length > 0);
  let readyOn = a.tick + FIRST_DOSE_AFTER;
  const drinkNext = () => {
    if (left.length === 0 || a.tick < readyOn) {
      return [];
    }
    readyOn = a.tick + POTION_DELAY;
    return drink(a, left.shift()!);
  };
  let next = steps.next();
  while (next.done !== true) {
    next = steps.next(yield [...drinkNext(), ...next.value]);
  }
  while (left.length > 0) {
    yield drinkNext();
  }
  return next.value;
}

function drink(a: AttackerApi, potion: PotionKind): Command[] {
  const dose = a.me.inventory.find((item) => item?.startsWith(potion));
  return dose === undefined || dose === null ? [] : a.clicks.drink(dose);
}
