import type { DefenderApi, Food, RunnerView, ScriptSteps } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";
import { NORTH_OF_TRAP } from "../tiles";

// where the defender drops a food that draws runners crashed on the trap food off it (user)
const DISTRACTION = tile(42, 38);
const CYCLE_TICKS = 10;
// the cycle ticks the rest of a stack multis and soft crashes on when its lowest id runner dies eating (defender guide)
const STACK_MULTI_TICK = 4;
const STACK_SOFT_TICKS = [7, 8, 9, 10];
// the cycle tick the take goes out on, so it lands on a soft tick once the crashed runners went for the food (recording)
const TAKE_CLICK_TICK = 5;
// the cycle tick the restock and repair go out on, before the runners' next search (recording)
const RESTOCK_CLICK_TICK = 3;
const RESTOCK_FOOD = 3;
const RETARGET_LIMIT = 20;
// the cycle tick after the one a crashed runner starts its free movement on
const AFTER_FREE_MOVEMENT_TICK = 7;
const FOODS: readonly Food[] = ["crackers", "tofu", "worms"];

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
 * tile before the defender can block it (user). The lead eats on the tick after it reaches the food and dies on the
 * charged trap.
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

// a carried food other than the call, e.g. the last call's, which keeps the call's food for the trap (recording)
function heldFood(d: DefenderApi, call: Food): Food {
  return FOODS.find((food) => food !== call && d.me.inventory.includes(food)) ?? call;
}

function cycleTick(d: DefenderApi): number {
  return d.game.runners.find(({ dying }) => !dying)?.cycleTick ?? 0;
}

/**
 * Draws runners crashed on the trap food off it (user's W7 recording, seed 366): drops a food nearby as the stack's lead
 * eats, takes it back on a soft tick once the crashed runners went for it, then restocks the trap and repairs it before
 * their next search. Returns false, with the food taken back at once, when every crashed runner walks off the tile on
 * its free movement instead.
 */
export function* distractCrashedRunners(d: DefenderApi): ScriptSteps<boolean> {
  d.note("distracted runners crashed on the trap food");
  yield* d.walkTo(DISTRACTION);
  // the drop goes out as the lead starts dying on the trap, which leaves the rest crashed there
  yield* d.waitUntil(
    () => d.game.runners.some(({ dying, position }) => dying && sameTile(position, NORTH_OF_TRAP)),
    Infinity,
  );
  const food = heldFood(d, yield* d.hearCall());
  yield* d.drop(1, food);
  const crashed = () => d.game.runners.filter(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP));
  // crashed runners that walk off on their free movement leave the tile for the defender to block
  yield* d.waitUntil(() => cycleTick(d) === AFTER_FREE_MOVEMENT_TICK, CYCLE_TICKS);
  if (crashed().length === 0) {
    yield* d.take(DISTRACTION, food);
    return false;
  }
  const drawn = ({ target }: RunnerView) => target !== null && sameTile(target.tile, DISTRACTION);
  yield* d.waitUntil(() => crashed().every(drawn), RETARGET_LIMIT);
  yield* d.waitUntil(() => cycleTick(d) === TAKE_CLICK_TICK, CYCLE_TICKS);
  yield* d.take(DISTRACTION, food);
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntil(() => cycleTick(d) === RESTOCK_CLICK_TICK, CYCLE_TICKS);
  const call = yield* d.hearCall();
  const repair = d.game.traps.east.needsRepair ? [d.clicks.repair()] : [];
  yield* d.send(...d.clicks.drop(call, RESTOCK_FOOD), ...repair);
  yield* d.waitUntil(() => d.me.idle, Infinity);
  return true;
}
