import type { GearKind } from "../items/items";

export const EQUIPMENT_SLOTS = [
  "head",
  "cape",
  "neck",
  "weapon",
  "body",
  "shield",
  "legs",
  "hands",
  "feet",
  "ring",
  "ammo",
] as const;
export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

/** The attack and strength bonuses the sim rolls with. */
export interface Bonuses {
  readonly stab: number;
  readonly slash: number;
  readonly crush: number;
  readonly ranged: number;
  readonly strength: number;
  readonly rangedStrength: number;
}

export const NO_BONUSES: Bonuses = { stab: 0, slash: 0, crush: 0, ranged: 0, strength: 0, rangedStrength: 0 };

/** The defence bonuses against the penance's attack styles: fighters crush, rangers ranged. */
export interface DefenceBonuses {
  readonly crush: number;
  readonly ranged: number;
}

interface GearStats {
  readonly slot: EquipmentSlot;
  readonly bonuses?: Partial<Bonuses>;
  readonly defence?: DefenceBonuses;
  /** Whether the weapon also takes up the shield slot. */
  readonly twoHanded?: true;
}

const ARROW: GearStats = { slot: "ammo", bonuses: { ranged: 46, rangedStrength: 125 } };
const MELEE_ALL = (bonus: number) => ({ stab: bonus, slash: bonus, crush: bonus });
// Dizana's quiver's passive, which its max cape keeps, for arrows shot from the ammo slot (wiki)
const DIZANA_ARROW_BONUSES: Partial<Bonuses> = { ranged: 10, rangedStrength: 1 };
// every skillcape has +9 to each defence and no attack bonuses
const SKILLCAPE: GearStats = { slot: "cape", defence: { crush: 9, ranged: 9 } };

// from the OSRS Wiki's infoboxes, without prayer bonuses
export const GEAR: Record<GearKind, GearStats> = {
  "3rd-age-bow": { slot: "weapon", twoHanded: true, bonuses: { ranged: 80 } },
  "venator-bow": { slot: "weapon", twoHanded: true, bonuses: { ranged: 90, rangedStrength: 25 } },
  "dark-bow": { slot: "weapon", twoHanded: true, bonuses: { ranged: 95 } },
  "magic-shortbow-i": { slot: "weapon", twoHanded: true, bonuses: { ranged: 75 } },
  "dragon-claws": {
    slot: "weapon",
    twoHanded: true,
    bonuses: { stab: 41, slash: 57, crush: -4, strength: 56 },
    defence: { crush: 7, ranged: 0 },
  },
  "burning-claws": {
    slot: "weapon",
    twoHanded: true,
    bonuses: { stab: 43, slash: 54, strength: 32 },
    defence: { crush: 1, ranged: 0 },
  },
  "toxic-blowpipe": { slot: "weapon", twoHanded: true, bonuses: { ranged: 30, rangedStrength: 20 } },
  "scorching-bow": { slot: "weapon", twoHanded: true, bonuses: { ranged: 124, rangedStrength: 40 } },
  "void-ranger-helm": { slot: "head", defence: { crush: 6, ranged: 6 } },
  "void-melee-helm": { slot: "head", defence: { crush: 6, ranged: 6 } },
  "elite-void-top": { slot: "body", defence: { crush: 45, ranged: 45 } },
  "elite-void-robe": { slot: "legs", defence: { crush: 30, ranged: 30 } },
  "void-knight-top": { slot: "body", defence: { crush: 45, ranged: 45 } },
  "void-knight-robe": { slot: "legs", defence: { crush: 30, ranged: 30 } },
  "void-knight-gloves": { slot: "hands", defence: { crush: 6, ranged: 6 } },
  "ferocious-gloves": { slot: "hands", bonuses: { ...MELEE_ALL(16), ranged: -16, strength: 14 } },
  "amulet-of-rancour": { slot: "neck", bonuses: { ...MELEE_ALL(25), ranged: -8, strength: 12 } },
  "necklace-of-rupture": { slot: "neck", bonuses: { ranged: 20, rangedStrength: 8 } },
  "amulet-of-torture": { slot: "neck", bonuses: { ...MELEE_ALL(15), strength: 10 } },
  "necklace-of-anguish": { slot: "neck", bonuses: { ranged: 15, rangedStrength: 5 } },
  "amulet-of-fury": {
    slot: "neck",
    bonuses: { ...MELEE_ALL(10), ranged: 10, strength: 8 },
    defence: { crush: 15, ranged: 15 },
  },
  "infernal-max-cape": {
    slot: "cape",
    bonuses: { ...MELEE_ALL(4), ranged: 1, strength: 8 },
    defence: { crush: 12, ranged: 12 },
  },
  "fire-max-cape": {
    slot: "cape",
    bonuses: { ...MELEE_ALL(1), ranged: 1, strength: 4 },
    defence: { crush: 11, ranged: 11 },
  },
  "dizanas-max-cape": { slot: "cape", bonuses: { ranged: 18, rangedStrength: 3 } },
  "avas-assembler": { slot: "cape", bonuses: { ranged: 8, rangedStrength: 2 }, defence: { crush: 1, ranged: 2 } },
  "avernic-treads-max": {
    slot: "feet",
    bonuses: { ...MELEE_ALL(5), ranged: 15, strength: 6, rangedStrength: 3 },
    defence: { crush: 25, ranged: 10 },
  },
  "primordial-boots": {
    slot: "feet",
    bonuses: { ...MELEE_ALL(2), ranged: -1, strength: 5 },
    defence: { crush: 22, ranged: 0 },
  },
  "pegasian-boots": { slot: "feet", bonuses: { ranged: 12, rangedStrength: 1 }, defence: { crush: 5, ranged: 5 } },
  "dragon-boots": { slot: "feet", bonuses: { ranged: -1, strength: 4 }, defence: { crush: 18, ranged: 0 } },
  "ranger-boots": { slot: "feet", bonuses: { ranged: 8 }, defence: { crush: 4, ranged: 0 } },
  "ultor-ring": { slot: "ring", bonuses: { strength: 12 } },
  "venator-ring": { slot: "ring", bonuses: { ranged: 10, rangedStrength: 2 } },
  "archers-ring-i": { slot: "ring", bonuses: { ranged: 8 }, defence: { crush: 0, ranged: 8 } },
  "berserker-ring-i": { slot: "ring", bonuses: { strength: 8 }, defence: { crush: 8, ranged: 0 } },
  "achievement-cape": SKILLCAPE,
  "cooking-cape": SKILLCAPE,
  "smithing-cape": SKILLCAPE,
  "woodcutting-cape": SKILLCAPE,
  "strength-cape": SKILLCAPE,
  "herblore-cape": SKILLCAPE,
  "ranging-cape": SKILLCAPE,
  "magic-cape": SKILLCAPE,
  "crafting-cape": SKILLCAPE,
  "construction-cape": SKILLCAPE,
  "prayer-cape": SKILLCAPE,
  "agility-cape": SKILLCAPE,
  // both give only magic defence
  "mind-shield": { slot: "shield" },
  "elemental-shield": { slot: "shield" },
  // a shield without stats
  "book-of-egg": { slot: "shield" },
  "bullet-arrow": ARROW,
  "field-arrow": ARROW,
  "blunt-arrow": ARROW,
  "barbed-arrow": ARROW,
};

/**
 * Returns the other slot that wearing the gear empties: a two-handed weapon takes off the shield, and a shield takes
 * off a two-handed weapon.
 */
export function clashingSlot(kind: GearKind, wornWeapon: GearKind | null): EquipmentSlot | null {
  if (GEAR[kind].twoHanded === true) {
    return "shield";
  }
  const twoHanded = wornWeapon !== null && GEAR[wornWeapon].twoHanded === true;
  return GEAR[kind].slot === "shield" && twoHanded ? "weapon" : null;
}

/** Returns the defence bonuses summed over the gear. */
export function sumDefence(gear: readonly GearKind[]): DefenceBonuses {
  return gear.reduce(
    (sum, kind) => {
      const defence = GEAR[kind].defence;
      return defence === undefined ? sum : { crush: sum.crush + defence.crush, ranged: sum.ranged + defence.ranged };
    },
    { crush: 0, ranged: 0 },
  );
}

/** Returns the bonuses summed over the gear, with Dizana's arrow bonuses when the player shoots arrows. */
export function sumBonuses(gear: readonly GearKind[], shootsArrows = false): Bonuses {
  const sum = { ...NO_BONUSES };
  const add = (bonuses: Partial<Bonuses>) => {
    for (const [name, value] of Object.entries(bonuses) as [keyof Bonuses, number][]) {
      sum[name] += value;
    }
  };
  for (const kind of gear) {
    add(GEAR[kind].bonuses ?? {});
    if (shootsArrows && kind === "dizanas-max-cape") {
      add(DIZANA_ARROW_BONUSES);
    }
  }
  return sum;
}
