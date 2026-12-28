import type { CombatNpcView, AttackerApi } from "../../core/api";
import { ticksToBowRange } from "./bow-reach";
import type { FightPlan } from "./fighting";
import { likelyTarget } from "../penance/target-guesses";

// fighters and rangers on a teammate who isn't an attacker go first, most of all the defender's and healer's, who tend
// to stay east and out of the attackers' view
const TEAMMATE_RANK = { defender: 0, healer: 0, collector: 1 } as const;
const UNRANKED = 2;

// the npc's rank by its target, lowest first
function teammateRank(a: AttackerApi, npc: CombatNpcView): number {
  const target = likelyTarget(a, npc);
  const role = target?.kind === "player" ? target.role : null;
  return role === null || role === "attacker" ? UNRANKED : TEAMMATE_RANK[role];
}

/**
 * Which npcs a fight chases. A plan that stays put chases only those in bow range and those on a teammate who isn't an
 * attacker.
 */
export class TeammateChase {
  readonly #a: AttackerApi;
  readonly #plan: FightPlan;

  constructor(a: AttackerApi, plan: FightPlan) {
    this.#a = a;
    this.#plan = plan;
  }

  /**
   * Returns the npc's rank by its target, lowest first. A plan that stays put for rangers leaves the fighters on
   * teammates to the attacker who fights those.
   */
  rank(npc: CombatNpcView): number {
    const { chase, prefer } = this.#plan;
    const left = chase === false && prefer === "ranger" && npc.kind === "fighter";
    return left ? UNRANKED : teammateRank(this.#a, npc);
  }

  /** Returns whether the fight goes after the npc from where the player stands. */
  chases(npc: CombatNpcView): boolean {
    const { chase = true } = this.#plan;
    return chase || this.inRange(npc) || this.onTeammate(npc);
  }

  /** Returns whether a plan that stays put chases the npc only because it's on a teammate. */
  onTeammate(npc: CombatNpcView): boolean {
    return this.#plan.chase === false && !this.inRange(npc) && this.rank(npc) !== UNRANKED;
  }

  /** Returns the ticks until a plan that stays put can shoot the npc, and 0 for one it chases anyway. */
  ticksToRange(npc: CombatNpcView): number {
    return this.#plan.chase !== false || this.onTeammate(npc) ? 0 : ticksToBowRange(this.#a, npc);
  }

  inRange(npc: CombatNpcView): boolean {
    return ticksToBowRange(this.#a, npc) < Infinity;
  }
}
