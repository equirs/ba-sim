import type { GearKind } from "../items";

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
// every skillcape has +9 to each defence and no attack bonuses
const SKILLCAPE: GearStats = { slot: "cape", defence: { crush: 9, ranged: 9 } };

// from the OSRS Wiki's infoboxes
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
  "toxic-blowpipe": { slot: "weapon", twoHanded: true, bonuses: { ranged: 30, rangedStrength: 20 } },
  "scorching-bow": { slot: "weapon", twoHanded: true, bonuses: { ranged: 124, rangedStrength: 40 } },
  "void-ranger-helm": { slot: "head", defence: { crush: 6, ranged: 6 } },
  "void-melee-helm": { slot: "head", defence: { crush: 6, ranged: 6 } },
  "elite-void-top": { slot: "body", defence: { crush: 45, ranged: 45 } },
  "elite-void-robe": { slot: "legs", defence: { crush: 30, ranged: 30 } },
  "void-knight-gloves": { slot: "hands", defence: { crush: 6, ranged: 6 } },
  "amulet-of-rancour": { slot: "neck", bonuses: { ...MELEE_ALL(25), ranged: -8, strength: 12 } },
  // its +3 prayer isn't modeled
  "necklace-of-rupture": { slot: "neck", bonuses: { ranged: 20, rangedStrength: 8 } },
  "infernal-max-cape": {
    slot: "cape",
    bonuses: { ...MELEE_ALL(4), ranged: 1, strength: 8 },
    defence: { crush: 12, ranged: 12 },
  },
  "avernic-treads-max": {
    slot: "feet",
    bonuses: { ...MELEE_ALL(5), ranged: 15, strength: 6, rangedStrength: 3 },
    defence: { crush: 25, ranged: 10 },
  },
  "ultor-ring": { slot: "ring", bonuses: { strength: 12 } },
  "achievement-cape": SKILLCAPE,
  "cooking-cape": SKILLCAPE,
  "smithing-cape": SKILLCAPE,
  "woodcutting-cape": SKILLCAPE,
  "strength-cape": SKILLCAPE,
  "herblore-cape": SKILLCAPE,
  "ranging-cape": SKILLCAPE,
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

/** Returns the bonuses summed over the gear. */
export function sumBonuses(gear: readonly GearKind[]): Bonuses {
  const sum = { ...NO_BONUSES };
  for (const kind of gear) {
    for (const [name, value] of Object.entries(GEAR[kind].bonuses ?? {}) as [keyof Bonuses, number][]) {
      sum[name] += value;
    }
  }
  return sum;
}
