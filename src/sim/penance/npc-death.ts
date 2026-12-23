import type { Hit } from "./hits";

/**
 * The ticks an NPC's death animation plays before it despawns. Fighters and rangers also count as dead and drop their
 * eggs then, with the "All of the Penance Fighters" message.
 */
export const DEATH_ANIMATION_TICKS = 2;

// healers killed by a poison tick start the animation once they've stood still this long
const STILL_TICKS = 3;

/** Returns the tick a dying NPC's death animation starts: once it has stood still 3 ticks since its last step. */
export function deathAnimationTick(diedOn: number, steppedOn: number | null): number {
  return Math.max(diedOn, (steppedOn ?? -STILL_TICKS) + STILL_TICKS);
}

/**
 * Returns the tick an NPC whose hitpoints ran out dies on. A kill in its own turn (e.g. poison) takes effect at once,
 * and a player's a tick later. A player's kill also takes effect at once when another hit lands at 0 hitpoints that
 * tick (overkill) or a player's hit is due the next tick. Returns null when no hit took its hitpoints.
 */
export function deathTick(hits: readonly Hit[], hitDueOn: (tick: number) => boolean): number | null {
  // hits after the killing one can only be 0s
  let killing = hits.length - 1;
  while (killing > 0 && hits[killing]!.amount === 0) {
    killing--;
  }
  const killer = hits[killing];
  if (killer === undefined) {
    return null;
  }
  const { tick, npcTurn } = killer;
  const overkill = hits.slice(killing + 1).some((hit) => hit.tick === tick);
  return npcTurn === true || overkill || hitDueOn(tick + 1) ? tick : tick + 1;
}
