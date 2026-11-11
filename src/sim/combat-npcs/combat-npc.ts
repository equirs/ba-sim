import { Stun } from "../cannon/stun";
import type { Hit, HitCause } from "../hits";
import type { Player } from "../player";
import type { Tile } from "../tile";

export type CombatKind = "fighter" | "ranger";

/** A penance fighter or ranger. */
export class CombatNpc {
  position: Tile;
  previousPosition: Tile;
  readonly maxHitpoints: number;
  readonly spawnedOn: number;
  readonly defenceLevel: number;
  target: Player | null = null;
  hitpoints: number;
  /** The tick its hitpoints ran out, after which it stops. */
  diedOn: number | null = null;
  /** The tick its death animation starts, once it has stood still long enough. */
  animatesOn: number | null = null;
  /** The tick of its latest step. */
  steppedOn: number | null = null;
  /** The tick of the npc's latest attack, for its animation. */
  attackedOn: number | null = null;
  nextAttackOn = 0;
  readonly hits: Hit[] = [];
  readonly stun = new Stun();

  constructor(
    readonly kind: CombatKind,
    /** The spawn order among npcs of the kind. */
    readonly id: number,
    spawn: { readonly tile: Tile; readonly hitpoints: number; readonly defence: number; readonly tick: number },
  ) {
    this.position = spawn.tile;
    this.previousPosition = spawn.tile;
    this.hitpoints = spawn.hitpoints;
    this.maxHitpoints = spawn.hitpoints;
    this.spawnedOn = spawn.tick;
    this.defenceLevel = spawn.defence;
  }

  get dying(): boolean {
    return this.diedOn !== null;
  }

  /** Takes a blue egg, which stuns a living npc. A dying one dies anyway, since its zombies aren't built. */
  takeBlue(tick: number): void {
    if (!this.dying) {
      this.stun.start(tick);
    }
  }

  /** Takes a hit, up to the hitpoints left. An egg's splash can hit for 0. */
  takeHit(amount: number, tick: number, cause: HitCause): void {
    if (this.hitpoints > 0) {
      const dealt = Math.min(amount, this.hitpoints);
      this.hitpoints -= dealt;
      this.hits.push({ amount: dealt, tick, hitpoints: this.hitpoints, ...cause });
    }
  }
}
