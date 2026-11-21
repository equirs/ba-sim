import type { HealerApi, PoisonFood, ScriptSteps } from "../core/api";
import { destroyOtherFood } from "./healers";

const POISON_FOODS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];
// a Take-X click on the healer machine gives this many
const TAKE_FOODS = 5;

/** Destroys food of the kind until the player holds `kept`. */
export function* destroyDownTo(h: HealerApi, food: PoisonFood, kept: number): ScriptSteps {
  const extra = h.me.count(food) - kept;
  // destroying deletes the first food of the kind, so clicks on the last slot keep landing
  const slot = h.me.inventory.lastIndexOf(food);
  if (extra > 0 && slot !== -1) {
    yield* h.send(...Array.from({ length: extra }, () => ({ type: "destroy", slot }) as const));
  }
}

/** Destroys the healer's vial to free its slot. Destroy opens a confirm, and Yes destroys the vial on the next tick. */
export function* destroyVial(h: HealerApi): ScriptSteps {
  const slot = h.me.inventory.indexOf("vial");
  if (slot !== -1) {
    yield* h.send({ type: "destroy", slot });
    yield* h.send(h.clicks.confirmDestroy());
  }
}

/** Destroys all but the heard food, then takes it until the player holds `full`. */
export function* restockCalledFood(h: HealerApi, full: number): ScriptSteps {
  yield* destroyOtherFood(h);
  const call = yield* h.hearCall();
  while (h.me.count(call) < full) {
    yield* h.takePoison(call);
  }
}

/**
 * Restocks `full` of each food the next call can be, which frees the inventory of the called food. The player keeps
 * `kept` of the uncalled food it has most of and takes more of it first, then takes the other. Once the call changes,
 * it stops when it has `full` of the new call.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { destroyVial, restockNextCallFoods } from "ba-sim/strats";
 *
 * export default healerScript({
 *   id: "restock",
 *   name: "Restock",
 *   role: "healer",
 *   waves: [10],
 *   *run(h) {
 *     yield* h.waitUntilTime(54.0);
 *     // with the horn alched and the vial destroyed, 4 kept and 2 takes, then 3 takes, fill the inventory
 *     yield* destroyVial(h);
 *     yield* restockNextCallFoods(h, 14, 4);
 *   },
 * });
 * ```
 */
export function* restockNextCallFoods(h: HealerApi, full: number, kept: number): ScriptSteps {
  const call = yield* h.hearCall();
  const [most, other] = POISON_FOODS.filter((food) => food !== call).sort((a, b) => h.me.count(b) - h.me.count(a)) as [
    PoisonFood,
    PoisonFood,
  ];
  yield* destroyDownTo(h, call, 0);
  yield* destroyDownTo(h, other, 0);
  yield* destroyDownTo(h, most, kept);
  const restocked = () => {
    const heard = h.heard;
    return heard !== null && heard !== call && h.me.count(heard) >= full;
  };
  const takes: [PoisonFood, number][] = [
    [most, Math.ceil((full - kept) / TAKE_FOODS)],
    [other, Math.ceil(full / TAKE_FOODS)],
  ];
  for (const [food, count] of takes) {
    for (let take = 0; take < count && !restocked(); take++) {
      yield* h.takePoison(food);
    }
  }
}
