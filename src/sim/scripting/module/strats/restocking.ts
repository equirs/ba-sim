import type { HealerApi, PoisonFood, ScriptSteps } from "../core/api";
import { chebyshev } from "../core/tile";
import { HEALER_DISPENSER } from "../tiles";
import { destroyOtherFood } from "./healers";
import type { RegCode } from "./reg-healer";

const POISON_FOODS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];
// a Take-X click on the healer machine gives this many
const TAKE_FOODS = 5;
const TICK = 0.6;
// the reg code's restock, keeping 4 of one food
const RESTOCKED = 14;
const KEPT_FOR_RESTOCK = 4;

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

// the last call's change, as the healer player hears it
const LAST_CALL_CHANGE = 60.6;
// the takes of the called food before a Stock-Up fills the rest
const LATE_TAKES = 2;

// whether the run to the dispenser, 2 tiles a tick, ends after the last call comes
function arrivesAfterCallChange(h: HealerApi): boolean {
  const ticks = Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2);
  return h.time + ticks * TICK > LAST_CALL_CHANGE + TICK / 2;
}

// Destroys the food left once the last call comes, takes its food twice and stocks up (user)
function* restockLate(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  yield* h.waitUntil(() => h.heard !== null && h.heard !== secondCall, Infinity);
  const call = yield* h.hearCall();
  yield* destroyOtherFood(h);
  for (let take = 0; take < LATE_TAKES; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

/**
 * Restocks 14 of each food the last call can be. A healer player who reaches the dispenser after the last call came only
 * keeps that call's food, takes it twice and stocks up.
 */
export function* restockRegLastCall(h: HealerApi, secondCall: PoisonFood, { restockVia }: RegCode): ScriptSteps {
  if (restockVia !== undefined && h.me.position.y >= restockVia.y) {
    yield* h.walkTo(restockVia);
  }
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  if (h.heard !== secondCall || arrivesAfterCallChange(h)) {
    yield* h.walkTo(HEALER_DISPENSER);
    yield* restockLate(h, secondCall);
    return;
  }
  // with the horn alched, the vial's slot is the last one 14 of each food needs
  yield* destroyVial(h);
  yield* restockNextCallFoods(h, RESTOCKED, KEPT_FOR_RESTOCK);
}
