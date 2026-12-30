import type { HealerApi, HealerView, PoisonFood, ScriptSteps } from "../../core/api";
import { stopWhen } from "../../utils/basics/each-tick";
import { feedUpTo } from "../../utils/healer/healers";
import { foodsEaten, livingHealer } from "../../utils/penance/last-seen";

/**
 * The 30s or 36s that gets the code's last foods. They're easy to mix up while they're stacked, so this keeps track of
 * the one you picked even if you later think it's the other one.
 */
export class CodedHealer {
  readonly #sighting: number | undefined;
  #id: number;
  #eaten: number;
  #owed: number;

  constructor(
    private readonly h: HealerApi,
    id: number,
    foods: number,
  ) {
    this.#sighting = livingHealer(h, id)?.sighting;
    this.#id = id;
    this.#eaten = foodsEaten(h, id);
    this.#owed = foods;
  }

  /** The healer, if it's alive and you still owe it foods. */
  get owed(): HealerView | undefined {
    this.#update();
    return this.#owed > 0 ? livingHealer(this.h, this.#id) : undefined;
  }

  /** Feeds it the foods you still owe it. */
  *feed(food?: () => PoisonFood): ScriptSteps {
    let mixedUp = true;
    while (mixedUp) {
      this.#update();
      const id = this.#id;
      const swapped = () => {
        this.#update();
        return this.#id !== id;
      };
      mixedUp = yield* stopWhen(swapped, feedUpTo(this.h, id, this.#owed, food === undefined ? {} : { food }));
    }
  }

  // foods count per id, so start over from the new id's count after a swap
  #update(): void {
    const id = this.h.game.healers.find(({ sighting }) => sighting === this.#sighting)?.id ?? this.#id;
    const eaten = foodsEaten(this.h, id);
    if (id === this.#id) {
      this.#owed -= Math.max(eaten - this.#eaten, 0);
    }
    this.#id = id;
    this.#eaten = eaten;
  }
}
