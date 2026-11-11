import type { Direction, ItemView, Tile } from "./api";

export interface RunnerView {
  /** The spawn order, from 1. */
  readonly id: number;
  readonly position: Tile;
  readonly destination: Tile;
  /** The food the runner walks to eat, if any. */
  readonly target: ItemView | null;
  /** The tick of the runner's 10-tick cycle, from 1 on the tick it spawns. */
  readonly cycleTick: number;
  readonly dying: boolean;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
  /** Whether its death already counted, as a zombie's from a blue egg does. */
  readonly deathCounted: boolean;
  /** How long it has stood still. A dying runner dies at 3. */
  readonly ticksStandingStill: number;
  readonly freeMovements: readonly Direction[];
  readonly spawnedOn: number;
}

export type CombatKind = "fighter" | "ranger";

/** A penance fighter or ranger. */
export interface CombatNpcView {
  readonly kind: CombatKind;
  /** The spawn order among its kind, from 1. */
  readonly id: number;
  readonly position: Tile;
  readonly hitpoints: number;
  readonly dying: boolean;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
}

/** A penance healer's target: a player's tile, or a runner by its spawn order. */
export type HealerTargetView =
  { readonly kind: "player"; readonly position: Tile } | { readonly kind: "runner"; readonly id: number };

export interface HealerView {
  /** The spawn order, from 1. */
  readonly id: number;
  readonly position: Tile;
  readonly destination: Tile;
  /** The tile its next step leads to, which walls and players can make its own tile. */
  readonly nextPosition: Tile;
  readonly target: HealerTargetView | null;
  /** The exact hitpoints, which a player in game can't see. See {@link HealerView.estimatedHitpoints}. */
  readonly hitpoints: number;
  /** The lowest hitpoints that fit the health bar, the most a player in game can tell. */
  readonly estimatedHitpoints: number;
  readonly maxHitpoints: number;
  /** The damage of the next poison hit, or 0 when not poisoned. */
  readonly poisonDamage: number;
  /** The tick of the next poison hit, which a player in game can only time from its hitsplats. */
  readonly nextPoisonHit: number;
  /** The damage of eggs that hit next tick, not counting a red egg's splash. */
  readonly eggDamageNextTick: number;
  /** How many foods of the called type it has eaten. */
  readonly foodsEaten: number;
  readonly spawnedOn: number;
  readonly dying: boolean;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
  /** Whether its death already counted, as a zombie's from a blue egg does. */
  readonly deathCounted: boolean;
  /** Whether a blue egg revived it at 0 hitpoints. It can't die again until it regenerates. */
  readonly zombie: boolean;
}
