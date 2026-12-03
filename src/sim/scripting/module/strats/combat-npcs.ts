import type { CombatNpcView, PlayerApi } from "../core/api";

/** Returns the spawned combat npc of the kind with the spawn order, if it is still alive. */
export function livingCombatNpc(a: PlayerApi, kind: "fighter" | "ranger", id: number): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === kind && npc.id === id && !npc.dying);
}

/** Returns whether every fighter and ranger left is dying in view, so none is left to fight. */
export function combatCleared(a: PlayerApi): boolean {
  return a.game.combatNpcsLeft === a.game.combatNpcs.filter(({ dying }) => dying).length;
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
