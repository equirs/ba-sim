import type { ItemKind } from "../../sim/items/items";
import { parseLoadouts, type AttackerLoadouts } from "../../sim/player/attacker-loadout";

/** The game's ids of the items a loadout can hold. Shared conditions use them, so an id must never change here. */
export const LOADOUT_ITEM_IDS: Partial<Record<ItemKind, number>> = {
  "attacker-horn": 10520,
  "3rd-age-bow": 12424,
  "venator-bow": 27610,
  "dark-bow": 11235,
  "magic-shortbow-i": 12788,
  "dragon-claws": 13652,
  "burning-claws": 29577,
  "toxic-blowpipe": 12926,
  "scorching-bow": 29591,
  "void-ranger-helm": 11664,
  "void-melee-helm": 11665,
  "elite-void-top": 13072,
  "elite-void-robe": 13073,
  "void-knight-top": 8839,
  "void-knight-robe": 8840,
  "void-knight-gloves": 8842,
  "ferocious-gloves": 22981,
  "amulet-of-rancour": 29801,
  "necklace-of-rupture": 33639,
  "amulet-of-torture": 19553,
  "necklace-of-anguish": 19547,
  "amulet-of-fury": 6585,
  "infernal-max-cape": 21285,
  "fire-max-cape": 13329,
  "dizanas-max-cape": 28902,
  "avas-assembler": 22109,
  "avernic-treads-max": 31097,
  "primordial-boots": 13239,
  "pegasian-boots": 13237,
  "dragon-boots": 11840,
  "ranger-boots": 2577,
  "ultor-ring": 28307,
  "venator-ring": 28310,
  "archers-ring-i": 11771,
  "berserker-ring-i": 11773,
  "divine-super-combat-4": 23685,
  "divine-ranging-4": 23733,
  "scrawled-note": 19511,
  "translated-note": 19513,
  "stone-tablet": 22991,
  "locator-orb": 22081,
  "shrink-me-quick": 11204,
  "nuffs-certificate": 9025,
  "book-of-egg": 29433,
  "commorb-v2": 9681,
  "mind-shield": 9731,
  "elemental-shield": 2890,
  "achievement-cape": 13069,
  "cooking-cape": 9802,
  "smithing-cape": 9796,
  "woodcutting-cape": 9808,
  "strength-cape": 9751,
  "herblore-cape": 9775,
  "crafting-cape": 9781,
  "construction-cape": 9790,
  "prayer-cape": 9760,
  "ranging-cape": 9757,
  "agility-cape": 9772,
  "magic-cape": 9763,
  "pet-rock": 3695,
  "ba-scroll": 10512,
};
const EMPTY_SLOT = 0;
const KINDS = new Map(Object.entries(LOADOUT_ITEM_IDS).map(([kind, id]) => [id, kind]));

/** A loadout with item ids for names and 0 for an empty slot. Empty slots at the end are left out. */
interface PackedLoadout {
  readonly worn: readonly number[];
  readonly inventory: readonly number[];
}

/** Shortens the loadouts for shared conditions. */
export function packLoadouts(loadouts: AttackerLoadouts): Record<string, PackedLoadout> {
  return Object.fromEntries(
    Object.entries(loadouts).map(([seat, { worn, inventory }]) => [
      seat,
      { worn: worn.map(idOf), inventory: withoutEmptyEnd(inventory.map(idOf)) },
    ]),
  );
}

/** Reads packed loadouts, or ones with item names. An unknown id leaves its slot empty. */
export function unpackLoadouts(packed: unknown): AttackerLoadouts {
  const names = (_key: string, value: unknown) => (typeof value === "number" ? (KINDS.get(value) ?? null) : value);
  return parseLoadouts(JSON.stringify(packed ?? {}, names));
}

function idOf(kind: ItemKind | null): number {
  return (kind !== null && LOADOUT_ITEM_IDS[kind]) || EMPTY_SLOT;
}

function withoutEmptyEnd(slots: readonly number[]): number[] {
  const end = slots.reduce((last, id, slot) => (id === EMPTY_SLOT ? last : slot + 1), 0);
  return slots.slice(0, end);
}
