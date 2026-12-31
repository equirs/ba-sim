import type { CombatKind } from "../penance/combat-npcs/combat-npc";
import type { PlayerLure } from "../penance/healers/healer-control";
import type { Tile } from "../tile";

/** The penance whose targets and roams can be chosen. */
export type ChoosingKind = "healer" | "fighter" | "ranger";

/** A target an npc takes, or a tile it roams to while idle. */
export type NpcChoice =
  | { readonly kind: "player"; readonly player: PlayerLure }
  /** A runner by spawn order, from 1, which only healers target. */
  | { readonly kind: "runner"; readonly runner: number }
  /** Starts on the tick, or as soon as the npc is idle. */
  | { readonly kind: "roam"; readonly to: Tile; readonly on?: number };

/** Each npc's choices in order, by its spawn order from 1 among its kind. */
export type NpcChoiceLists = Readonly<Record<number, readonly NpcChoice[]>>;

/** A fighter or ranger, by its spawn order from 1. */
export interface CombatNpcId {
  readonly kind: CombatKind;
  readonly id: number;
}

/** How hits roll: each for its max, its average rounded to a whole number, or 0. */
export type HitRolls = "max" | "average" | "miss";

/**
 * Choices to play a wave with instead of rolls from a seed. Anything left out has a fixed default (see `FixedRolls`),
 * and a choice the game can't make throws an error.
 */
export interface FixedChoices {
  /** The healers' targets and roams. Targets alternate players and runners, unless a blue egg brings one back. */
  readonly healers?: NpcChoiceLists;
  /** The fighters' targets, which they pick every 10 ticks, and their roams, which come before the first target. */
  readonly fighters?: NpcChoiceLists;
  /** The rangers' choices, which work like the fighters'. */
  readonly rangers?: NpcChoiceLists;
  /** The players' hits on fighters and rangers, "average" by default. */
  readonly playerHits?: HitRolls;
  /** Fighters and rangers that the players' next hit misses. List one again for another miss. A whole spec is one hit. */
  readonly misses?: readonly CombatNpcId[];
  /** The fighters' and rangers' hits on players, "average" by default. */
  readonly penanceHits?: HitRolls;
}
