import type { HealerApi, HealerView, PoisonFood } from "../../core/api";
import { feedHeldByRunners } from "../healer/healers";
import type { RunnerGuard } from "./moving";

/**
 * The runner guard for spamming healers beside the runners' path, where briefly bumping or blocking a runner matters
 * little.
 */
export const SPAM_GUARD: RunnerGuard = { timed: true };

/**
 * Picks the healer to feed next, skipping ones that a runner's path keeps the player from feeding, e.g. to rp the ones
 * by the cannon while the 66s waits beside the runners. Sticks with that other healer until it eats, so the player
 * doesn't walk back and forth. If every healer has to wait, picks the first.
 */
export class UnheldTargets {
  private instead: { readonly id: number; readonly foods: number } | null = null;

  /** Returns the next healer to feed, or null for none. `pick` orders the healers that need food. */
  next(
    h: HealerApi,
    food: PoisonFood,
    left: readonly HealerView[],
    pick: (options: readonly HealerView[]) => HealerView | null,
  ): HealerView | null {
    const held = (healer: HealerView) => feedHeldByRunners(h, healer.id, food, SPAM_GUARD);
    const kept = left.find(({ id, foodsEaten }) => id === this.instead?.id && foodsEaten === this.instead.foods);
    if (kept !== undefined && !held(kept)) {
      return kept;
    }
    this.instead = null;
    const first = pick(left);
    let options = left;
    for (let target = first; target !== null; target = pick(options)) {
      if (!held(target)) {
        this.instead = target === first ? null : { id: target.id, foods: target.foodsEaten };
        return target;
      }
      options = options.filter(({ id }) => id !== target!.id);
    }
    return first;
  }
}
