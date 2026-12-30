import type { Game } from "../game";
import { record, recordHits, subjectName } from "../log/wave-log";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import { damageBy } from "../penance/hits";
import type { Player } from "../player/player";
import { roleLevel, type LevelOptions } from "../player/role-level";
import type { Rng } from "../rng";

/** A player's hit on its way to a fighter or ranger. */
export interface PendingHit {
  readonly npc: CombatNpc;
  readonly by: Player;
  /** The rolled damage, before the attacker level's bonus. */
  readonly damage: number;
  /**
   * Whether the hit answered the call on the attack tick. A player whose turn comes before the scroller's on a call
   * change tick still attacks under the old call.
   */
  readonly correct: boolean;
  readonly attackedOn: number;
  readonly landsOn: number;
  /** Whether the hit starts a burn, which only a hit that matches the call does. */
  readonly burns?: boolean;
}

/** Returns the damage a hit deals: its roll plus the attacker's level if it answered the call, else nothing. */
export function dealtDamage(options: LevelOptions, hit: Pick<PendingHit, "damage" | "correct">): number {
  return hit.correct ? hit.damage + roleLevel(options, "attacker") : 0;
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

  /** Returns whether a hit on the npc is due on the tick. */
  isDue(npc: CombatNpc, tick: number): boolean {
    return this.pending.some((hit) => hit.npc === npc && hit.landsOn === tick);
  }

  /**
   * Lands the hits due this tick. A hit on an npc killed this tick shows a 0, and one on an npc killed earlier is lost.
   * The npc may turn on the hitter.
   */
  land(game: Game): void {
    const tick = game.ticks;
    for (const hit of this.pending.filter((pending) => pending.landsOn === tick)) {
      if (hit.npc.dying) {
        continue;
      }
      const overkill = hit.npc.hitpoints === 0;
      hit.npc.takeHit(dealtDamage(game.options, hit), tick, damageBy(hit.by, hit.attackedOn));
      recordHits(game, hit.npc);
      if (hit.burns === true && hit.correct) {
        hit.npc.burns.start(tick);
      }
      if (!overkill) {
        this.wrongHits += hit.correct ? 0 : 1;
        const idle = hit.npc.target === null;
        hit.npc.retaliate(hit.by, tick);
        if (idle) {
          record(game, hit.npc, `targets ${subjectName(game, hit.by)}`, "target");
        }
      }
    }
    this.pending = this.pending.filter((pending) => pending.landsOn > tick);
  }
}
