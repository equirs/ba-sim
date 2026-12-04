import spells from "./spells.json";

/** The client's three spell filter groups. */
export type SpellType = "combat" | "utility" | "teleport";

export interface Spell {
  readonly name: string;
  readonly description: string;
  readonly level: number;
  readonly type: SpellType;
  /** Whether casting takes runes. */
  readonly needsRunes: boolean;
  /** Sprites for the 24 pixel and 40 pixel icons, castable or not. */
  readonly icons: { readonly on: number; readonly off: number; readonly largeOn: number; readonly largeOff: number };
}

/** The standard spellbook from the game cache (enum 1982, printed by dev/cache-export SpellDump), in the client's order. */
export const SPELLS = spells as readonly Spell[];

export function isAlchemy({ name }: Spell): boolean {
  return name === "Low Level Alchemy" || name === "High Level Alchemy";
}
