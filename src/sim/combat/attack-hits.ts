import type { AttackStyle } from "../calls";
import type { CombatNpc } from "../combat-npcs/combat-npc";
import { damageBy } from "../hits";
import type { Player } from "../player";
import type { Rng } from "../rng";

// attacker level 5 adds 5 to every correct hit, misses included
const LEVEL_BONUS = 5;

/** A player's hit on its way to a fighter or ranger. */
export interface PendingHit {
  readonly npc: CombatNpc;
  readonly by: Player;
  /** The rolled damage, before the attacker level's bonus. */
  readonly damage: number;
  /** The call the hit answers, from the arrows or the melee stance, or null for one that answers none (e.g. a dart). */
  readonly style: AttackStyle | null;
  readonly attackedOn: number;
  readonly landsOn: number;
}

/** Returns the damage a hit deals: its roll plus the level bonus if it answers the call, else nothing. */
export function dealtDamage(hit: Pick<PendingHit, "damage" | "style">, call: AttackStyle): number {
  return hit.style === call ? hit.damage + LEVEL_BONUS : 0;
}

/** The players' hits on fighters and rangers, which land after a delay. */
export class AttackHits {
  /** Wrong-style hits so far, which cost honour after the first. */
  wrongHits = 0;
  private pending: PendingHit[] = [];

  /** Rolls players' accuracy and damage, apart from other streams so attacks can't change what else happens. */
  constructor(readonly rng: Rng) {}

  add(hit: PendingHit): void {
    this.pending.push(hit);
  }

  /**
   * Lands the hits due this tick. A hit that answers the call deals its damage plus the level bonus, and a wrong one
   * deals nothing. The call is read as the hit lands, which is unverified. A hit on an npc that died first is lost. The
   * npc may turn on the hitter (logs: 119 of 138 hits on idle fighters and rangers did).
   */
  land(tick: number, call: AttackStyle): void {
    for (const hit of this.pending.filter((pending) => pending.landsOn === tick)) {
      if (hit.npc.dying || hit.npc.hitpoints === 0) {
        continue;
      }
      this.wrongHits += hit.style === call ? 0 : 1;
      hit.npc.takeHit(dealtDamage(hit, call), tick, damageBy(hit.by, hit.attackedOn));
      hit.npc.retaliate(hit.by, tick);
    }
    this.pending = this.pending.filter((pending) => pending.landsOn > tick);
  }
}
