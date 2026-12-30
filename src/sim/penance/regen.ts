const REGEN_INTERVAL = 100;

/** Returns whether penance regenerates a hitpoint on the tick, counting from a tick after its spawn plus any stuns. */
export function regenIsDue(countsFrom: number, tick: number): boolean {
  return tick > countsFrom && (tick - countsFrom) % REGEN_INTERVAL === 0;
}
