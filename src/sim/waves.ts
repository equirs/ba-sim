export interface RunnerCounts {
  /** Runners alive at once; the rest wait as reserves. */
  readonly cap: number;
  readonly total: number;
}

// from the OSRS Wiki's wave information table (initial spawns + reserves)
const RUNNERS: Record<number, RunnerCounts> = {
  1: { cap: 2, total: 2 },
  2: { cap: 2, total: 3 },
  3: { cap: 2, total: 4 },
  4: { cap: 3, total: 4 },
  5: { cap: 4, total: 5 },
  6: { cap: 4, total: 6 },
  7: { cap: 5, total: 6 },
  8: { cap: 5, total: 7 },
  9: { cap: 5, total: 9 },
  10: { cap: 5, total: 6 },
};

export function runnerCounts(wave: number): RunnerCounts {
  const counts = RUNNERS[wave];
  if (counts === undefined) {
    throw new Error(`no runner counts for wave ${wave}`);
  }
  return counts;
}
