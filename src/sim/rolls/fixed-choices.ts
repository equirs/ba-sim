import type { PlayerLure } from "../penance/healers/healer-control";
import type { Tile } from "../tile";

/** A target a healer takes, or a tile it roams to while idle. */
export type HealerChoice =
  | { readonly kind: "player"; readonly player: PlayerLure }
  /** A runner by spawn order, from 1. */
  | { readonly kind: "runner"; readonly runner: number }
  /** Starts on the tick, or as soon as the healer is idle. */
  | { readonly kind: "roam"; readonly to: Tile; readonly on?: number };

/** How hits roll: each for its max, its average rounded to a whole number, or 0. */
export type HitRolls = "max" | "average" | "miss";

/**
 * Choices to play a wave with instead of rolls from a seed. Anything left out has a fixed default (see `FixedRolls`),
 * and a choice the game can't make throws an error.
 */
export interface FixedChoices {
  /** Each healer's choices in order, by its spawn order from 1. Targets alternate players and runners. */
  readonly healers?: Readonly<Record<number, readonly HealerChoice[]>>;
  /** The players' hits on fighters and rangers, "average" by default. */
  readonly playerHits?: HitRolls;
  /** The fighters' and rangers' hits on players, "average" by default. */
  readonly penanceHits?: HitRolls;
}
