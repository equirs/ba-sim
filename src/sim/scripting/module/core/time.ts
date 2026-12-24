/**
 * A game tick's length in seconds.
 *
 * @category Wave times
 */
export const TICK = 0.6;

/**
 * Returns the tick the wave timer shows the time on.
 *
 * @example
 * ```ts
 * const sixtySpawn = waveTick(60.0); // 100
 * ```
 *
 * @category Wave times
 */
export function waveTick(seconds: number): number {
  return Math.round(seconds / TICK);
}

/**
 * Returns the tick's wave time in seconds, as the Ba Minigame plugin's in-wave timer shows it: 0.0 at the start, 6.0 on
 * the first penance spawn.
 *
 * @category Wave times
 */
export function waveSeconds(tick: number): number {
  return tick * TICK;
}

/**
 * Returns a tick's wave time as players type it in friends chat, whole seconds without the ".0".
 *
 * @example
 * ```ts
 * // "66" for tick 110, "62.4" for tick 104
 * d.chat(typedTime(110));
 * ```
 *
 * @category Wave times
 */
export function typedTime(tick: number): string {
  const tenths = Math.round(tick * TICK * 10);
  return tenths % 10 === 0 ? `${tenths / 10}` : (tenths / 10).toFixed(1);
}
