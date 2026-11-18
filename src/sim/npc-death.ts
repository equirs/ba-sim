/**
 * The ticks an NPC's death animation plays before it despawns (logs: 290 of 292 healers, 272 of 273 runners). Fighters
 * and rangers also count as dead and drop their eggs then, with the "All of the Penance Fighters" message.
 */
export const DEATH_ANIMATION_TICKS = 2;

// healer logs: 205 of 206 killed by a poison tick start the animation once they've stood still this long
const STILL_TICKS = 3;

/** Returns the tick a dying NPC's death animation starts: once it has stood still 3 ticks since its last step. */
export function deathAnimationTick(diedOn: number, steppedOn: number | null): number {
  return Math.max(diedOn, (steppedOn ?? -STILL_TICKS) + STILL_TICKS);
}
