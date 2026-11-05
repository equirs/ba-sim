import type { Role } from "../game";

/** How a healer picks a new destination once it has no target: as in game, never, or always far southeast. */
export type HealerRoam = "random" | "stay" | "narnia";

/** Forced choices for a healer, which tests use to reach best and worst cases. Unset choices are rolled as in game. */
export interface HealerRule {
  readonly roam?: HealerRoam;
  /** The roles it targets first among the players it sees. Ties and other players are rolled. */
  readonly prefer?: readonly Role[];
  /** The runner it targets among those in range. */
  readonly runner?: "oldest" | "newest";
}

/** Forced healer choices for a whole wave, with rules by healer id that replace the rule for all of them. */
export interface HealerControl {
  readonly all?: HealerRule;
  readonly byId?: Readonly<Record<number, HealerRule>>;
}

/** The roaming extremes for testing a strat: healers that wait where their last spray left them, and narnias. */
export const HEALER_SCENARIOS = {
  best: { all: { roam: "stay" } },
  random: {},
  worst: { all: { roam: "narnia" } },
} as const satisfies Record<string, HealerControl>;

/** Returns the rule the control gives the healer, which is empty without one. */
export function healerRule(control: HealerControl | undefined, id: number): HealerRule {
  return control?.byId?.[id] ?? control?.all ?? {};
}
