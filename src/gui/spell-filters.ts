/** The spellbook's filter rows, top to bottom, each on by default (client script 2603). */
export const SPELL_FILTERS = [
  { name: "combat", label: "Show <col=ffffff>Combat</col> spells" },
  { name: "teleport", label: "Show <col=ffffff>Teleport</col> spells" },
  { name: "utility", label: "Show <col=ffffff>Utility</col> spells" },
  { name: "level", label: "Show spells you lack the Magic level to cast" },
  { name: "runes", label: "Show spells you lack the runes to cast" },
  { name: "requirements", label: "Show spells you lack the requirements to cast" },
  { name: "resizing", label: "Enable icon resizing (outside PvP areas)" },
] as const;

export type SpellFilter = (typeof SPELL_FILTERS)[number]["name"];

/** The filter rows switched off, kept in local storage under the key as the game keeps them on the account. */
export class SpellFilters {
  private readonly off: Set<SpellFilter>;

  constructor(
    private readonly storage: Storage | null,
    private readonly key: string,
    startingOff: readonly SpellFilter[] = [],
  ) {
    this.off = new Set(parseOff(read(storage, key)) ?? startingOff);
  }

  isOn(filter: SpellFilter): boolean {
    return !this.off.has(filter);
  }

  toggle(filter: SpellFilter): void {
    if (!this.off.delete(filter)) {
      this.off.add(filter);
    }
    try {
      this.storage?.setItem(this.key, JSON.stringify([...this.off]));
    } catch {
      // storage can be full or blocked; the filters still work for this visit
    }
  }
}

function read(storage: Storage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

// null when nothing usable is saved
function parseOff(json: string | null): SpellFilter[] | null {
  try {
    const saved: unknown = JSON.parse(json ?? "null");
    return Array.isArray(saved) ? saved.filter((name) => SPELL_FILTERS.some((row) => row.name === name)) : null;
  } catch {
    return null;
  }
}
