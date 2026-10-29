// Interaction timings. Unconfirmed ones are open questions in the plan doc, pending in-game logs. While a trap is
// being repaired, clicks are dropped, as seen in game.

/** Ticks from the start of a repair until the trap is charged. The player can move again from the tick after. */
export const REPAIR_TICKS = 4;

/**
 * Ticks the zombie hand emote stalls movement and interactions. A pickup clicked during the stall lands from the
 * adjacent tile on the tick after it.
 */
export const EMOTE_STALL_TICKS = 2;
