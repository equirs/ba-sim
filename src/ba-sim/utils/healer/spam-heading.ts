import type { HealerApi, HealerView } from "../../core/api";
import { chebyshev } from "../../core/tile";

/**
 * The healer the spam set out for, kept until its food lands while the player closes in, so the player doesn't turn
 * back and forth between two healers on opposite sides (e.g. W9's 8th north of the cannon and a follower west of it).
 */
export class SpamHeading {
  private headed: { readonly id: number; readonly foods: number; readonly distance: number } | null = null;

  constructor(private readonly h: HealerApi) {}

  /** Returns the healer set out for, if it's still among the options, not fed since and no farther off. */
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

  /** Sets out for the healer, or for none. */
  setOut(target: HealerView | null): void {
    this.headed =
      target === null
        ? null
        : { id: target.id, foods: target.foodsEaten, distance: chebyshev(target.position, this.h.me.position) };
  }
}
