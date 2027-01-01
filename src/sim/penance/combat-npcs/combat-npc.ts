import { Stun } from "../../cannon/stun";
import { Burns } from "./burns";
import { SPAWN_FACING } from "../facing";
import { DEATH_ANIMATION_TICKS } from "../npc-death";
import { hitLands, recordHit, type Hit, type HitCause } from "../hits";
import { regenIsDue } from "../regen";
import type { Player } from "../../player/player";
import type { Tile } from "../../tile";
import type { PenanceStep } from "../trail";

export type CombatKind = "fighter" | "ranger";

// each wave's levels from the cache's NPC definitions. Wave 10 reuses wave 7's
const COMBAT_LEVELS: Readonly<Record<CombatKind, readonly number[]>> = {
  fighter: [30, 32, 37, 42, 47, 56, 61, 68, 77, 61],
  ranger: [21, 25, 32, 38, 43, 51, 57, 64, 72, 57],
};

/** Returns the combat level of the wave's fighters or rangers. */
export function combatLevel(kind: CombatKind, wave: number): number {
  return COMBAT_LEVELS[kind][wave - 1]!;
}

/** The ticks between a fighter's or ranger's attacks. */
export const ATTACK_INTERVAL = 4;
// an idle npc that gets hit waits half its attack interval before it attacks
const FLINCH_TICKS = Math.floor(ATTACK_INTERVAL / 2);

/** A penance fighter or ranger. */
export class CombatNpc {
  /** Its number among all penance, which orders their turns. */
  index = 0;
  position: Tile;
  previousPosition: Tile;
  /** Every step it has taken, oldest first. */
  readonly trail: PenanceStep[] = [];
  readonly spawnTile: Tile;
  /** Where it walks to: its target, or where it roams to without one. */
  destination: Tile;
  readonly maxHitpoints: number;
  readonly spawnedOn: number;
  readonly defenceLevel: number;
  target: Player | null = null;
  /** The way its model faces, in degrees clockwise from north. */
  facing = SPAWN_FACING;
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
  // regeneration counts its 100-tick steps from here, which blue eggs push back
  private regenFrom: number;
  readonly hits: Hit[] = [];
  readonly stun = new Stun();
  readonly burns = new Burns();

  constructor(
    readonly kind: CombatKind,
    /** The spawn order among npcs of the kind. */
    readonly id: number,
    spawn: { readonly tile: Tile; readonly hitpoints: number; readonly defence: number; readonly tick: number },
  ) {
    this.position = spawn.tile;
    this.previousPosition = spawn.tile;
    this.spawnTile = spawn.tile;
    this.destination = spawn.tile;
    this.hitpoints = spawn.hitpoints;
    this.maxHitpoints = spawn.hitpoints;
    this.spawnedOn = spawn.tick;
    this.regenFrom = spawn.tick + 1;
    this.defenceLevel = spawn.defence;
  }

  get dying(): boolean {
    return this.diedOn !== null;
  }

  /** Returns the tick its death animation has played long enough to count it dead, or null while it lives. */
  get deadOn(): number | null {
    return this.animatesOn === null ? null : this.animatesOn + DEATH_ANIMATION_TICKS;
  }

  /**
   * Turns an idle npc on the player whose hit just landed, and holds back its next attack. One that already has a
   * target keeps it and doesn't flinch. Eggs don't count.
   */
  retaliate(player: Player, tick: number): void {
    if (this.target === null) {
      this.target = player;
      this.nextAttackOn = Math.max(this.nextAttackOn, tick + FLINCH_TICKS);
    }
  }

  /** Regenerates 1 hitpoint if it's due and the npc is hurt but alive. Returns whether it did. */
  regenerate(tick: number): boolean {
    if (!regenIsDue(this.regenFrom, tick) || this.hitpoints === 0 || this.hitpoints === this.maxHitpoints) {
      return false;
    }
    this.hitpoints++;
    return true;
  }

  /** Takes a blue egg, which stuns a living npc. A dying one dies anyway, since its zombies aren't built. */
  takeBlue(tick: number): void {
    if (!this.dying) {
      this.regenFrom += this.stun.start(tick);
    }
  }

  /** Takes a hit, up to the hitpoints left. A hit after the killing one on the same tick shows a 0. */
  takeHit(amount: number, tick: number, cause: HitCause): void {
    if (hitLands(this, tick)) {
      recordHit(this, amount, tick, cause);
    }
  }
}
