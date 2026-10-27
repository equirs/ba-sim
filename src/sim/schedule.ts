// Tick numbers match the plugin logs: the wave's first tick is 1, and the in-game wave clock reads (tick - 1) × 0.6s.

const CALL_INTERVAL = 50;
const SPAWN_INTERVAL = 10;

/** Returns whether the calls change on this tick (30s, 60s, … on the wave clock). */
export function isCallChangeTick(tick: number): boolean {
  return tick > 1 && tick % CALL_INTERVAL === 1;
}

/** Returns whether penance and logs spawn on this tick (every 6s). */
export function isSpawnTick(tick: number): boolean {
  return tick > 0 && tick % SPAWN_INTERVAL === 0;
}

/** Returns the in-game wave clock in seconds. */
export function waveSeconds(tick: number): number {
  return Math.max(tick - 1, 0) * 0.6;
}
