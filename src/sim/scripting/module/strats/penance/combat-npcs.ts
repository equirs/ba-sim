import type { CombatNpcView, PlayerApi } from "../../core/api";
import { waveTick } from "../../core/time";

/** Returns the spawned combat npc of the kind with the spawn order, if it is still alive. */
export function livingCombatNpc(a: PlayerApi, kind: "fighter" | "ranger", id: number): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === kind && npc.id === id && !npc.dying);
}

/** Returns whether the npc spawned at the time or later, e.g. the 24s fighter or one held back by the cap. */
export function spawnedFrom({ spawnedOn }: { readonly spawnedOn: number }, time: number): boolean {
  return spawnedOn >= waveTick(time);
}

/** Returns whether the npc spawned at the time, e.g. a claw specced spawn. */
export function spawnedAt({ spawnedOn }: { readonly spawnedOn: number }, time: number): boolean {
  return spawnedOn === waveTick(time);
}

/** Returns the living npc of the kind that spawned at the time or later, e.g. the 30s ranger. */
export function livingSpawnedFrom(a: PlayerApi, kind: "fighter" | "ranger", time: number): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === kind && !npc.dying && spawnedFrom(npc, time));
}

/**
 * Returns whether every fighter and ranger left is dying in view, so none is left to fight. One alive in view counts even
 * when the player's own count says they're all dead, since it can miss one.
 */
export function combatCleared({ game }: PlayerApi): boolean {
  return game.combatNpcs.every(({ dying }) => dying) && game.combatNpcsLeft <= game.combatNpcs.length;
}

/** Returns whether one fighter or ranger is left to kill, with none left to spawn, e.g. for a dark bow finish. */
export function lastPenanceLeft(a: PlayerApi): boolean {
  return a.game.combatNpcsLeft - a.game.combatNpcs.filter(({ dying }) => dying).length === 1;
}

/**
 * Returns whether the player's own hits still in flight will kill the npc, from XP drops whose splats haven't shown yet.
 * A drop spread over several npcs (e.g. venator bounces) can't tell, so it counts for none.
 */
export function ownHitsKill(a: PlayerApi, npc: CombatNpcView): boolean {
  const { slot } = a.me;
  const landed = (tick: number) => npc.hitsplats.some(({ by, attackedOn }) => by === slot && attackedOn === tick);
  const pending = a.me.xpDrops
    .filter(({ target, tick }) => target?.kind === npc.kind && target.id === npc.id && !landed(tick))
    .reduce((sum, { damage }) => sum + damage, 0);
  return pending > 0 && pending >= npc.hitpoints;
}
