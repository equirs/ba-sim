// Interaction timings. Unconfirmed ones are open questions in the plan doc, pending in-game logs. While a BA object
// (dispenser, trap) is being used, clicks are dropped, as seen in game.

/**
 * Ticks from the start of a repair until the trap is charged (measured). The player is assumed to be released on
 * that same tick.
 */
export const REPAIR_TICKS = 4;

/**
 * Ticks from operating a dispenser until its items arrive, from world record footage: food appears at the end of the
 * tick after the dispenser is operated, so a player who clicked at 0.0 has food at 1.8 and moves at 2.4.
 */
export const DISPENSE_TICKS = 1;

/** Ticks of movement the zombie hand emote stalls (assumed). */
export const EMOTE_STALL_TICKS = 1;
