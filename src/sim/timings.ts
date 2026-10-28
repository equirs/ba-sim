// Interaction timings. Unconfirmed ones are open questions in the plan doc, pending in-game logs. While a trap is
// being repaired, clicks are dropped, as seen in game.

/**
 * Ticks from the start of a repair until the trap is charged (measured). The player is assumed to be released on
 * that same tick.
 */
export const REPAIR_TICKS = 4;

/**
 * Ticks of movement the zombie hand emote stalls, from in-game logs: a pickup clicked the tick after the emote still
 * lands from the adjacent tile, and a walk clicked after that moves.
 */
export const EMOTE_STALL_TICKS = 2;
