import type { HealerApi, HealerView } from "../../core/api";
import { chebyshev } from "../../core/tile";

/**
 * Remembers the healer the spam is heading for until its food lands, as long as the player is closing in. This stops
 * the player from turning back and forth between two healers on opposite sides, e.g. W9's 8th north of the cannon and a
 * follower west of it.
 */
export class SpamHeading {
  private headed: { readonly id: number; readonly foods: number; readonly distance: number } | null = null;

  constructor(private readonly h: HealerApi) {}

  /**
   * Returns the healer the player is heading for, if it's still an option, hasn't been fed since and isn't farther
   * away.
   */
  kept(options: readonly HealerView[]): HealerView | undefined {
    const headed = this.headed;
    return headed === null
      ? undefined
      : options.find(
          ({ id, foodsEaten, position }) =>
            id === headed.id &&
            foodsEaten === headed.foods &&
            chebyshev(position, this.h.me.position) <= headed.distance,
        );
  }

  /** Sets the healer to head for, or none. */
  setOut(target: HealerView | null): void {
    this.headed =
      target === null
        ? null
        : { id: target.id, foods: target.foodsEaten, distance: chebyshev(target.position, this.h.me.position) };
  }
}
