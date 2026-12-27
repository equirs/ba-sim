import type { CombatNpcView, HealerView, RunnerView } from "../../ba-sim/core/api";

export interface Views {
  healers: readonly HealerView[];
  runners: readonly RunnerView[];
  combatNpcs: readonly CombatNpcView[];
}

/**
 * The penance views the seats' scripts read between two ticks, built once for all of them. Clear it whenever the game
 * changes. The arrays are frozen, since a script sorting one in place would reorder it for the others.
 */
export class PenanceViews {
  #views: Partial<Views> = {};

  clear(): void {
    this.#views = {};
  }

  /** Returns the view built for the key since the last clear, building it now if there is none. */
  get<K extends keyof Views>(key: K, build: () => Views[K]): Views[K] {
    return (this.#views[key] ??= Object.freeze(build()) as Views[K]);
  }
}
