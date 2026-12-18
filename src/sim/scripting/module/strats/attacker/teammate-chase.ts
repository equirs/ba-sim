import type { CombatNpcView, PlayerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { rangeOf } from "./bows";
import { BOW_RANGE, weaponOf, type FightPlan } from "./fighting";
import { AttackSpots } from "./off-limits";
import { inSpawnSight } from "./spawn-sight";
import { bowFor } from "./venator";

// fighters and rangers on a teammate who isn't an attacker go first, most of all the defender's and healer's, who tend
// to stay east and out of the attackers' view (user)
const TEAMMATE_RANK = { defender: 0, healer: 0, collector: 1 } as const;
const UNRANKED = 2;
// from wave 5, attackers keep out of the healer spawn's sight in the first call (user)
const SPAWN_SIGHT_WAVE = 5;

/** Returns the npc's rank by its target, lowest first. */
export function teammateRank(a: PlayerApi, { target }: CombatNpcView): number {
  const role = target === null ? null : a.game.player(target).role;
  return role === null || role === "attacker" ? UNRANKED : TEAMMATE_RANK[role];
}

/**
 * Which npcs a fight chases: all of them, or for a plan that stays put, those in bow range and those on a teammate who
 * isn't an attacker, before they take the teammate out of view (user). From wave 5 such a chase keeps out of the healer
 * spawn's sight, unless the plan has its own off-limits tiles.
 */
export class TeammateChase {
  readonly #a: PlayerApi;
  readonly #plan: FightPlan;
  /** The tiles a chase of an npc on a teammate keeps off, if the plan doesn't name its own. */
  readonly spots: AttackSpots | undefined;

  constructor(a: PlayerApi, plan: FightPlan) {
    this.#a = a;
    this.#plan = plan;
    const limited = plan.chase === false && plan.offLimits === undefined && a.game.wave >= SPAWN_SIGHT_WAVE;
    this.spots = limited ? new AttackSpots(a, inSpawnSight) : undefined;
  }

  /** Returns whether the fight goes after the npc from where the player stands. */
  chases(npc: CombatNpcView): boolean {
    const { chase = true } = this.#plan;
    return chase || this.inRange(npc) || this.onTeammate(npc);
  }

  /** Returns whether a plan that stays put chases the npc only because it's on a teammate. */
  onTeammate(npc: CombatNpcView): boolean {
    const a = this.#a;
    if (this.#plan.chase !== false || this.inRange(npc) || teammateRank(a, npc) === UNRANKED) {
      return false;
    }
    return this.spots === undefined || this.spots.spot(npc, rangeOf(weaponOf(a, bowFor(a, npc)))) !== null;
  }

  inRange(npc: CombatNpcView): boolean {
    return chebyshev(this.#a.me.position, npc.position) <= BOW_RANGE;
  }
}
