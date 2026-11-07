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

export interface HealerCounts extends RunnerCounts {
  readonly hitpoints: number;
}

// from the OSRS Wiki's wave information table, whose hitpoints match the damage logged on killed healers
const HEALERS: Record<number, HealerCounts> = {
  1: { cap: 2, total: 2, hitpoints: 27 },
  2: { cap: 3, total: 3, hitpoints: 32 },
  3: { cap: 2, total: 3, hitpoints: 37 },
  4: { cap: 3, total: 4, hitpoints: 43 },
  5: { cap: 4, total: 5, hitpoints: 49 },
  6: { cap: 4, total: 6, hitpoints: 55 },
  7: { cap: 4, total: 7, hitpoints: 60 },
  8: { cap: 5, total: 7, hitpoints: 67 },
  9: { cap: 6, total: 8, hitpoints: 76 },
  10: { cap: 4, total: 7, hitpoints: 60 },
};

export function healerCounts(wave: number): HealerCounts {
  const counts = HEALERS[wave];
  if (counts === undefined) {
    throw new Error(`no healer counts for wave ${wave}`);
  }
  return counts;
}

// from the OSRS Wiki's wave information table and the attacker doc, which agree
const FIGHTERS: Record<number, HealerCounts> = {
  1: { cap: 2, total: 4, hitpoints: 28 },
  2: { cap: 2, total: 5, hitpoints: 29 },
  3: { cap: 5, total: 5, hitpoints: 32 },
  4: { cap: 5, total: 6, hitpoints: 37 },
  5: { cap: 3, total: 6, hitpoints: 38 },
  6: { cap: 5, total: 6, hitpoints: 49 },
  7: { cap: 5, total: 7, hitpoints: 50 },
  8: { cap: 7, total: 7, hitpoints: 55 },
  9: { cap: 6, total: 8, hitpoints: 56 },
  10: { cap: 5, total: 7, hitpoints: 50 },
};

const RANGERS: Record<number, HealerCounts> = {
  1: { cap: 2, total: 4, hitpoints: 20 },
  2: { cap: 3, total: 4, hitpoints: 28 },
  3: { cap: 3, total: 6, hitpoints: 29 },
  4: { cap: 3, total: 6, hitpoints: 34 },
  5: { cap: 5, total: 6, hitpoints: 41 },
  6: { cap: 5, total: 7, hitpoints: 50 },
  7: { cap: 6, total: 7, hitpoints: 50 },
  8: { cap: 5, total: 8, hitpoints: 54 },
  9: { cap: 7, total: 8, hitpoints: 58 },
  10: { cap: 6, total: 7, hitpoints: 50 },
};

export function fighterCounts(wave: number): HealerCounts {
  return FIGHTERS[wave]!;
}

export function rangerCounts(wave: number): HealerCounts {
  return RANGERS[wave]!;
}
