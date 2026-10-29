// Tick numbers match the ba-achievements plugin logs, where the wave's first tick is 1.

const CALL_INTERVAL = 50;
const SPAWN_INTERVAL = 10;
/** The tick the calls first change, at 30.6s, unless a stall extends the first call. */
export const FIRST_CALL_CHANGE = 51;

/**
 * Returns whether the calls change on this tick: first on `firstChange`, then on the usual ticks after it (30.6s, then
 * every 30s, on the wave timer).
 */
export function isCallChangeTick(tick: number, firstChange = FIRST_CALL_CHANGE): boolean {
  return nextCallChange(tick - 1, firstChange) === tick;
}

/** Returns the ticks until the calls' usual change, which the in-game timer counts down to even when a stall extends a call. */
export function ticksUntilCallChange(tick: number): number {
  return nextCallChange(tick, FIRST_CALL_CHANGE) - tick;
}

// the first call change after the tick
function nextCallChange(tick: number, firstChange: number): number {
  if (tick < firstChange) {
    return firstChange;
  }
  return FIRST_CALL_CHANGE + (Math.floor((tick - FIRST_CALL_CHANGE) / CALL_INTERVAL) + 1) * CALL_INTERVAL;
}

/** Returns whether penance and logs spawn on this tick (every 6s on the wave timer). */
export function isSpawnTick(tick: number): boolean {
  return tick > 0 && tick % SPAWN_INTERVAL === 0;
}

/**
 * Returns the wave time in seconds as the Ba Minigame plugin's in-wave timer shows it: 0.0 at the start, 6.0 on the
 * first penance spawn.
 */
export function waveSeconds(tick: number): number {
  return tick * 0.6;
}

/** Returns the tick the wave timer shows the time on, which counts in 0.6s steps. */
export function waveTick(seconds: number): number {
  return Math.round(seconds / 0.6);
}
