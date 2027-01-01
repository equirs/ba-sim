// the highest index the game gives out, and where it starts over after that
const LAST_INDEX = 65_535;
const FIRST_AFTER_OVERFLOW = 32_768;

/** Numbers every penance from one shared counter as it spawns. */
export class NpcIndices {
  constructor(private upcoming = 0) {}

  next(): number {
    const index = this.upcoming;
    this.upcoming = index === LAST_INDEX ? FIRST_AFTER_OVERFLOW : index + 1;
    return index;
  }
}

/** Returns the NPCs in the order they act. After an overflow, newer spawns act before older ones. */
export function byIndex<T extends { readonly index: number }>(npcs: readonly T[]): T[] {
  return [...npcs].sort((a, b) => a.index - b.index);
}
