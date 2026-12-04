/** A game tick's length in seconds. */
export const TICK = 0.6;

/**
 * Returns the tick the wave timer shows the time on.
 *
 * @example
 * ```ts
 * const sixtySpawn = waveTick(60.0); // 100
 * ```
 */
export function waveTick(seconds: number): number {
  return Math.round(seconds / TICK);
}

/**
 * Returns the tick's wave time in seconds, as the Ba Minigame plugin's in-wave timer shows it: 0.0 at the start, 6.0 on
 * the first penance spawn.
 */
export function waveSeconds(tick: number): number {
  return tick * TICK;
}
