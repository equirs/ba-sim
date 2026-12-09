import type { CombatKind } from "../penance/combat-npcs/combat-npc";
import type { AlchSpell } from "./commands";

/**
 * The standard spellbook's spells that target an NPC, from the game cache's spell list. Players cast them without runes
 * to make an NPC the last one they interacted with, for red click lures (user).
 */
export const NPC_SPELLS = [
  "Wind Strike",
  "Confuse",
  "Water Strike",
  "Earth Strike",
  "Weaken",
  "Fire Strike",
  "Wind Bolt",
  "Curse",
  "Bind",
  "Water Bolt",
  "Earth Bolt",
  "Fire Bolt",
  "Crumble Undead",
  "Wind Blast",
  "Water Blast",
  "Iban Blast",
  "Snare",
  "Magic Dart",
  "Earth Blast",
  "Fire Blast",
  "Saradomin Strike",
  "Claws of Guthix",
  "Flames of Zamorak",
  "Wind Wave",
  "Water Wave",
  "Vulnerability",
  "Earth Wave",
  "Enfeeble",
  "Fire Wave",
  "Entangle",
  "Stun",
  "Wind Surge",
  "Water Surge",
  "Earth Surge",
  "Fire Surge",
] as const;

export type NpcSpell = (typeof NPC_SPELLS)[number];

/** A spell selected in the spellbook to cast on the next thing clicked. */
export type SelectedSpell = AlchSpell | NpcSpell;

/** An NPC a spell can be cast at, by its spawn order among its kind. */
export interface NpcRef {
  readonly kind: "healer" | "runner" | CombatKind;
  readonly id: number;
}

/** The spellbook's names for the alchemy spells. */
export const ALCH_SPELLS: Readonly<Record<AlchSpell, string>> = {
  low: "Low Level Alchemy",
  high: "High Level Alchemy",
};

export function isNpcSpell(spell: string): spell is NpcSpell {
  return (NPC_SPELLS as readonly string[]).includes(spell);
}

/** Returns the spell's name in the spellbook. */
export function spellName(spell: SelectedSpell): string {
  return spell === "low" || spell === "high" ? ALCH_SPELLS[spell] : spell;
}

export function sameNpc(a: NpcRef | null, b: NpcRef): boolean {
  return a !== null && a.kind === b.kind && a.id === b.id;
}
