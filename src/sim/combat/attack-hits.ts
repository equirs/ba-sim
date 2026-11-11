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
  /** The call the hit answers, from the arrows or the melee stance. */
  readonly style: AttackStyle;
  readonly landsOn: number;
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
   * deals nothing. The call is read as the hit lands, which is unverified. A hit on an npc that died first is lost.
   */
  land(tick: number, call: AttackStyle): void {
    for (const hit of this.pending.filter((pending) => pending.landsOn === tick)) {
      if (hit.npc.dying || hit.npc.hitpoints === 0) {
        continue;
      }
      const right = hit.style === call;
      this.wrongHits += right ? 0 : 1;
      // whether a wrong hit shows a 0 splat is unverified
      hit.npc.takeHit(right ? hit.damage + LEVEL_BONUS : 0, tick, damageBy(hit.by));
    }
    this.pending = this.pending.filter((pending) => pending.landsOn > tick);
  }
}
