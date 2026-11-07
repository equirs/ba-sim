import type { Player } from "../player";
import type { Tile } from "../tile";

export type CombatKind = "fighter" | "ranger";

/** A hit a fighter or ranger took, for hitsplats. */
export interface CombatHit {
  readonly amount: number;
  readonly tick: number;
}

/** A penance fighter or ranger. */
export class CombatNpc {
  position: Tile;
  previousPosition: Tile;
  readonly maxHitpoints: number;
  readonly spawnedOn: number;
  target: Player | null = null;
  hitpoints: number;
  diedOn: number | null = null;
  /** The tick of the npc's latest attack, for its animation. */
  attackedOn: number | null = null;
  nextAttackOn = 0;
  readonly hits: CombatHit[] = [];

  constructor(
    readonly kind: CombatKind,
    /** The spawn order among npcs of the kind. */
    readonly id: number,
    spawn: { readonly tile: Tile; readonly hitpoints: number; readonly tick: number },
  ) {
    this.position = spawn.tile;
    this.previousPosition = spawn.tile;
    this.hitpoints = spawn.hitpoints;
    this.maxHitpoints = spawn.hitpoints;
    this.spawnedOn = spawn.tick;
  }

  get dying(): boolean {
    return this.diedOn !== null;
  }

  /** Takes a hit, up to the hitpoints left. An egg's splash can hit for 0. */
  takeHit(amount: number, tick: number): void {
    if (this.hitpoints > 0) {
      const dealt = Math.min(amount, this.hitpoints);
      this.hitpoints -= dealt;
      this.hits.push({ amount: dealt, tick });
    }
  }
}
