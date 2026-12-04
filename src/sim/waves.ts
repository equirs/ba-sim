/** A wave's penance of one kind: how many are alive at once, and how many in all. */
export interface PenanceCounts {
  /** How many are alive at once; the rest wait as reserves. */
  readonly cap: number;
  readonly total: number;
}

// from the OSRS Wiki's wave information table (initial spawns + reserves)
const RUNNERS: Record<number, PenanceCounts> = {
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

export function runnerCounts(wave: number): PenanceCounts {
  const counts = RUNNERS[wave];
  if (counts === undefined) {
    throw new Error(`no runner counts for wave ${wave}`);
  }
  return counts;
}

export interface HealerCounts extends PenanceCounts {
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

export interface CombatCounts extends HealerCounts {
  /** The defence level, from the OSRS Wiki. Penance have no defence bonuses. */
  readonly defence: number;
}

// from the OSRS Wiki's wave information table and the attacker doc, which agree
const FIGHTERS: Record<number, CombatCounts> = {
  1: { cap: 2, total: 4, hitpoints: 28, defence: 25 },
  2: { cap: 2, total: 5, hitpoints: 29, defence: 27 },
  3: { cap: 5, total: 5, hitpoints: 32, defence: 34 },
  4: { cap: 5, total: 6, hitpoints: 37, defence: 37 },
  5: { cap: 3, total: 6, hitpoints: 38, defence: 44 },
  6: { cap: 5, total: 6, hitpoints: 49, defence: 48 },
  7: { cap: 5, total: 7, hitpoints: 50, defence: 52 },
  8: { cap: 7, total: 7, hitpoints: 55, defence: 62 },
  9: { cap: 6, total: 8, hitpoints: 56, defence: 66 },
  10: { cap: 5, total: 7, hitpoints: 50, defence: 52 },
};

const RANGERS: Record<number, CombatCounts> = {
  1: { cap: 2, total: 4, hitpoints: 20, defence: 21 },
  2: { cap: 3, total: 4, hitpoints: 28, defence: 29 },
  3: { cap: 3, total: 6, hitpoints: 29, defence: 33 },
  4: { cap: 3, total: 6, hitpoints: 34, defence: 42 },
  5: { cap: 5, total: 6, hitpoints: 41, defence: 46 },
  6: { cap: 5, total: 7, hitpoints: 50, defence: 54 },
  7: { cap: 6, total: 7, hitpoints: 50, defence: 61 },
  8: { cap: 5, total: 8, hitpoints: 54, defence: 68 },
  9: { cap: 7, total: 8, hitpoints: 58, defence: 80 },
  10: { cap: 6, total: 7, hitpoints: 50, defence: 61 },
};

export function fighterCounts(wave: number): CombatCounts {
  return FIGHTERS[wave]!;
}

export function rangerCounts(wave: number): CombatCounts {
  return RANGERS[wave]!;
}
