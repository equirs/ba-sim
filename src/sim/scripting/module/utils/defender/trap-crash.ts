import type { DefenderApi, Food, RunnerView, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { DISTRACTION_FOOD, NORTH_OF_TRAP } from "../../tiles";
import { TICK } from "../../core/time";

const CYCLE_TICKS = 10;
// the cycle ticks the rest of a stack multis and soft crashes on when its lowest id runner dies eating
const STACK_MULTI_TICK = 4;
const STACK_SOFT_TICKS = [7, 8, 9, 10];
// the cycle tick the take goes out on, so it lands on a soft tick once the crashed runners went for the food
const TAKE_CLICK_TICK = 5;
// the cycle tick the restock and repair go out on, before the runners' next search
const RESTOCK_CLICK_TICK = 3;
const RESTOCK_FOOD = 3;
const RETARGET_LIMIT = 20;
// the cycle tick after the one a crashed runner starts its free movement on
const AFTER_FREE_MOVEMENT_TICK = 7;
const FOODS: readonly Food[] = ["crackers", "tofu", "worms"];
// the stack's lead eats this long after the step-off click: the defender steps off, then the lead steps on and eats
const STEP_OFF_EAT_TICKS = 3;

// the runners walking to the trap food together with its lowest id one, which eats first
function trapFoodStack(d: DefenderApi): RunnerView[] {
  const going = d.game.runners
    .filter(({ dying, target }) => !dying && target !== null && sameTile(target.tile, NORTH_OF_TRAP))
    .sort((a, b) => a.id - b.id);
  const [lead] = going;
  return lead === undefined ? [] : going.filter(({ position }) => sameTile(position, lead.position));
}

/**
 * Returns whether a stack walking to the trap food will leave runners hard crashed on top of it, where they take the
 * tile before the defender can block it. The lead eats on the tick after it reaches the food and dies on the charged
 * trap.
 *
 * @category Trap crashes
 */
export function stackHardCrashes(d: DefenderApi): boolean {
  const [lead, ...rest] = trapFoodStack(d);
  if (lead === undefined || rest.length === 0 || d.game.traps.east.charges === 0) {
    return false;
  }
  const ticks = chebyshev(lead.position, NORTH_OF_TRAP) + 1;
  const eatsOn = ((lead.cycleTick - 1 + ticks) % CYCLE_TICKS) + 1;
  return eatsOn !== STACK_MULTI_TICK && !STACK_SOFT_TICKS.includes(eatsOn);
}

/**
 * Draws runners crashed on the trap food off it from the distraction food tile. Drops a food there, and takes it back
 * on a soft tick once the crashed runners went for it. Then walks back onto the trap food. Returns false, with the food
 * taken back at once, when every crashed runner walks off the tile on its free movement instead.
 */
export function* drawOffTheTrapFood(d: DefenderApi): ScriptSteps<boolean> {
  if (!sameTile(d.me.position, DISTRACTION_FOOD)) {
    yield* d.walkTo(DISTRACTION_FOOD);
  }
  const food = heldFood(d, yield* d.hearCall());
  yield* d.drop(1, food);
  const crashed = () => d.game.runners.filter(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP));
  // crashed runners that walk off on their free movement leave the tile for the defender to block
  yield* d.waitUntil(() => cycleTick(d) === AFTER_FREE_MOVEMENT_TICK, CYCLE_TICKS);
  if (crashed().length === 0) {
    yield* d.take(DISTRACTION_FOOD, food);
    return false;
  }
  const drawn = ({ target }: RunnerView) => target !== null && sameTile(target.tile, DISTRACTION_FOOD);
  yield* d.waitUntil(() => crashed().every(drawn), RETARGET_LIMIT);
  yield* d.waitUntil(() => cycleTick(d) === TAKE_CLICK_TICK, CYCLE_TICKS);
  yield* d.take(DISTRACTION_FOOD, food);
  yield* d.walkTo(NORTH_OF_TRAP);
  return true;
}

// a carried food other than the call, e.g. the last call's, which keeps the call's food for the trap
function heldFood(d: DefenderApi, call: Food): Food {
  return FOODS.find((food) => food !== call && d.me.inventory.includes(food)) ?? call;
}

function cycleTick(d: DefenderApi): number {
  return d.game.runners.find(({ dying }) => !dying)?.cycleTick ?? 0;
}

// the multikill after the lead eats on the cycle tick, or null for a tick that hard crashes the rest
function multiAfterEat(eatsOn: number): number | null {
  if (eatsOn === STACK_MULTI_TICK) {
    return 0;
  }
  return STACK_SOFT_TICKS.includes(eatsOn) ? CYCLE_TICKS + STACK_MULTI_TICK - eatsOn : null;
}

/**
 * Waits for the step-off click that has a stack's lead eat on a soft tick, so the rest soft crash and search for food
 * again rather than hard crash on the trap food.
 *
 * @category Trap crashes
 */
export function* waitForSoftStepOff(d: DefenderApi): ScriptSteps {
  const eatsOn = () => ((cycleTick(d) - 1 + STEP_OFF_EAT_TICKS) % CYCLE_TICKS) + 1;
  yield* d.waitUntil(() => STACK_SOFT_TICKS.includes(eatsOn()), CYCLE_TICKS);
}

/**
 * Returns the earliest step-off click whose multikill comes once the last runner is on the stack, by the latest time, or
 * null. A lead that eats on a soft tick leaves the rest to multi on the next cycle's tick 4, a slow multi.
 *
 * @category Trap and multikills
 */
export function slowMultiClick(d: DefenderApi, onTheStackBy: number, latest: number): number | null {
  const now = cycleTick(d);
  for (let ticks = 0; d.time + (ticks + STEP_OFF_EAT_TICKS) * TICK <= latest + TICK / 2; ticks++) {
    const eatsOn = ((now - 1 + ticks + STEP_OFF_EAT_TICKS) % CYCLE_TICKS) + 1;
    const after = multiAfterEat(eatsOn);
    const multi = after === null ? null : d.time + (ticks + STEP_OFF_EAT_TICKS + after) * TICK;
    if (multi !== null && multi >= onTheStackBy - TICK / 2 && multi <= latest + TICK / 2) {
      return Math.round((d.time + ticks * TICK) * 10) / 10;
    }
  }
  return null;
}

/**
 * Draws runners crashed on the trap food off it. Drops a food nearby as the stack's lead eats, and takes it back on a
 * soft tick once the crashed runners went for it. Then restocks and repairs the trap before their next search. Returns
 * false, with the food taken back at once, when every crashed runner walks off the tile on its free movement instead.
 *
 * @category Trap crashes
 */
export function* distractCrashedRunners(d: DefenderApi): ScriptSteps<boolean> {
  d.note("distracted runners crashed on the trap food");
  yield* d.walkTo(DISTRACTION_FOOD);
  // the drop goes out as the lead starts dying on the trap, which leaves the rest crashed there
  yield* d.waitUntil(
    () => d.game.runners.some(({ dying, position }) => dying && sameTile(position, NORTH_OF_TRAP)),
    Infinity,
  );
  if (!(yield* drawOffTheTrapFood(d))) {
    return false;
  }
  yield* d.waitUntil(() => cycleTick(d) === RESTOCK_CLICK_TICK, CYCLE_TICKS);
  const call = yield* d.hearCall();
  const repair = d.game.traps.east.needsRepair ? [d.clicks.repair()] : [];
  yield* d.send(...d.clicks.drop(call, RESTOCK_FOOD), ...repair);
  yield* d.waitUntil(() => d.me.idle, Infinity);
  return true;
}
