import type { HealerApi, HealerView, PoisonFood } from "../../core/api";
import { feedHeldByRunners } from "../healer/healers";
import type { RunnerGuard } from "./moving";

/** The runner guard of a spam beside the runners' way: a runner bumped or blocked for a short time matters little (user). */
export const SPAM_GUARD: RunnerGuard = { timed: true };

/**
 * Picks the healer to feed next, passing over those whose feed a runner's way holds up, so the player rps the others
 * meanwhile (user: e.g. the rps by the cannon while the 66s waits beside the runners). The one picked instead stays
 * the target until it eats, or the player walks back and forth between them. With every feed held, the first.
 */
export class UnheldTargets {
  private instead: { readonly id: number; readonly foods: number } | null = null;

  /** Returns the next target from `pick`, which orders the healers left to feed, or null to feed none. */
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
