import type { Role } from "../../game";
import type { Seat } from "../../player/scroll-order";

/** A player to lure a healer onto, by their place on the team. */
export type PlayerLure = "main" | "second" | "healer" | "collector" | "defender";

/** A target to lure a healer onto: a player, a runner by spawn order from 1, or null to leave it rolled. */
export type LureTarget = PlayerLure | number | null;

// no scroll order seats both a 2nd attacker and a 2nd healer, so "second" means whichever it has
const LURE_SEATS: Readonly<Record<PlayerLure, readonly Seat[]>> = {
  main: ["main attacker"],
  second: ["2nd attacker", "2nd healer"],
  healer: ["healer"],
  collector: ["collector"],
  defender: ["defender"],
};

/** Returns whether the lure names the seat. */
export function luresSeat(lure: LureTarget, seat: Seat | undefined): boolean {
  return typeof lure === "string" && seat !== undefined && LURE_SEATS[lure].includes(seat);
}

/** How a healer picks a new destination once it has no target: as in game, never, or far from the healer players. */
export type HealerRoam = "random" | "stay" | "narnia";

/** Forced choices for a healer, which tests use to reach best and worst cases. Unset choices are rolled as in game. */
export interface HealerRule {
  readonly roam?: HealerRoam;
  /** The roles it targets first among the players it sees. Ties and other players are rolled. */
  readonly prefer?: readonly Role[];
  /** The runner it targets among those in range. */
  readonly runner?: "oldest" | "newest";
  /**
   * The targets it takes in order, which alternate players and runners from its first. Each one it has among its
   * options replaces the roll, which still happens so other healers' rolls don't shift.
   */
  readonly lures?: readonly LureTarget[];
}

/** Forced healer choices for a whole wave, with rules by healer id whose choices replace the rule for all of them. */
export interface HealerControl {
  readonly all?: HealerRule;
  readonly byId?: Readonly<Record<number, HealerRule>>;
}

/**
 * The roaming extremes for testing a strat: healers that wait where their last spray left them, and narnias that walk
 * far from the healer players (user).
 */
export const HEALER_SCENARIOS = {
  best: { all: { roam: "stay" } },
  random: {},
  worst: { all: { roam: "narnia" } },
} as const satisfies Record<string, HealerControl>;

/**
 * Returns the rule the control gives the healer: the rule for all, with the healer's own choices over it, e.g. lures
 * for one healer on top of the roam for every healer.
 */
export function healerRule(control: HealerControl | undefined, id: number): HealerRule {
  return { ...control?.all, ...control?.byId?.[id] };
}
