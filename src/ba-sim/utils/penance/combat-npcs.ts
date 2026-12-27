import type { AttackerApi, CombatNpcView, PlayerApi } from "../../core/api";
import { waveTick } from "../../core/time";

/**
 * Returns the spawned combat npc of the kind with the spawn order, if it is still alive.
 *
 * @category Finding penance
 */
export function livingCombatNpc(a: PlayerApi, kind: "fighter" | "ranger", id: number): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === kind && npc.id === id && !npc.dying);
}

/**
 * Returns whether the npc spawned at the time or later, e.g. the 24s fighter or one held back by the cap.
 *
 * @category Finding penance
 */
export function spawnedFrom({ spawnedOn }: { readonly spawnedOn: number }, time: number): boolean {
  return spawnedOn >= waveTick(time);
}

/**
 * Returns whether the npc spawned at the time, e.g. a claw specced spawn.
 *
 * @category Finding penance
 */
export function spawnedAt({ spawnedOn }: { readonly spawnedOn: number }, time: number): boolean {
  return spawnedOn === waveTick(time);
}

/**
 * Returns the living npc of the kind that spawned at the time or later, e.g. the 30s ranger.
 *
 * @category Finding penance
 */
export function livingSpawnedFrom(a: PlayerApi, kind: "fighter" | "ranger", time: number): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === kind && !npc.dying && spawnedFrom(npc, time));
}

/**
 * Returns whether every fighter and ranger left is dying in view, so none is left to fight. One alive in view counts even
 * when the player's own count says they're all dead, since it can miss one.
 *
 * @category Spawns and deaths
 */
export function combatCleared({ game }: PlayerApi): boolean {
  return game.combatNpcs.every(({ dying }) => dying) && game.combatNpcsLeft <= game.combatNpcs.length;
}

/**
 * Returns whether one fighter or ranger is left to kill, with none left to spawn, e.g. for a dark bow finish.
 *
 * @category Spawns and deaths
 */
export function lastPenanceLeft(a: PlayerApi): boolean {
  return a.game.combatNpcsLeft - a.game.combatNpcs.filter(({ dying }) => dying).length === 1;
}

/**
 * Returns whether the player's own hits still in flight will kill the npc.
 *
 * @category Poison and deaths
 */
export function ownHitsKill(a: AttackerApi, npc: CombatNpcView): boolean {
  const pending = damageInFlight(a, npc);
  return pending > 0 && pending >= npc.hitpoints;
}

/**
 * Returns the damage of the player's own hits still in flight at the npc, from XP drops whose splats haven't shown yet.
 * A drop spread over several npcs (e.g. venator bounces) can't tell, so it counts for none.
 *
 * @category Poison and deaths
 */
export function damageInFlight(a: AttackerApi, npc: CombatNpcView): number {
  const { slot } = a.me;
  const landed = (tick: number) => npc.hitsplats.some(({ by, attackedOn }) => by === slot && attackedOn === tick);
  return a.me.xpDrops
    .filter(({ target, tick }) => target?.kind === npc.kind && target.id === npc.id && !landed(tick))
    .reduce((sum, { damage }) => sum + damage, 0);
}
