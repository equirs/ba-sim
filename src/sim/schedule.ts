// Tick numbers match the ba-achievements plugin logs, where the wave's first tick is 1.

const CALL_INTERVAL = 50;
const SPAWN_INTERVAL = 10;

/** Returns whether the calls change on this tick (30.6s, then every 30s, on the wave timer). */
export function isCallChangeTick(tick: number): boolean {
  return tick > 1 && tick % CALL_INTERVAL === 1;
}

/** Returns the ticks from this one until the calls next change. */
export function ticksUntilCallChange(tick: number): number {
  return tick < 1 ? CALL_INTERVAL + 1 - tick : CALL_INTERVAL - ((tick - 1) % CALL_INTERVAL);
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
