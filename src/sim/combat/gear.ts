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

/** The attack and strength bonuses the sim rolls with. Defence bonuses wait until penance roll accuracy on players. */
export interface Bonuses {
  readonly stab: number;
  readonly slash: number;
  readonly crush: number;
  readonly ranged: number;
  readonly strength: number;
  readonly rangedStrength: number;
}

export const NO_BONUSES: Bonuses = { stab: 0, slash: 0, crush: 0, ranged: 0, strength: 0, rangedStrength: 0 };

interface GearStats {
  readonly slot: EquipmentSlot;
  readonly bonuses?: Partial<Bonuses>;
}

const ARROW: GearStats = { slot: "ammo", bonuses: { ranged: 46, rangedStrength: 125 } };
const MELEE_ALL = (bonus: number) => ({ stab: bonus, slash: bonus, crush: bonus });

// from the OSRS Wiki's infoboxes
export const GEAR: Record<GearKind, GearStats> = {
  "3rd-age-bow": { slot: "weapon", bonuses: { ranged: 80 } },
  "venator-bow": { slot: "weapon", bonuses: { ranged: 90, rangedStrength: 25 } },
  "dark-bow": { slot: "weapon", bonuses: { ranged: 95 } },
  "magic-shortbow-i": { slot: "weapon", bonuses: { ranged: 75 } },
  "dragon-claws": { slot: "weapon", bonuses: { stab: 41, slash: 57, crush: -4, strength: 56 } },
  "toxic-blowpipe": { slot: "weapon", bonuses: { ranged: 30, rangedStrength: 20 } },
  "scorching-bow": { slot: "weapon", bonuses: { ranged: 124, rangedStrength: 40 } },
  "void-ranger-helm": { slot: "head" },
  "void-melee-helm": { slot: "head" },
  "elite-void-top": { slot: "body" },
  "elite-void-robe": { slot: "legs" },
  "void-knight-gloves": { slot: "hands" },
  "amulet-of-rancour": { slot: "neck", bonuses: { ...MELEE_ALL(25), ranged: -8, strength: 12 } },
  // its +3 prayer isn't modeled
  "necklace-of-rupture": { slot: "neck", bonuses: { ranged: 20, rangedStrength: 8 } },
  "infernal-max-cape": { slot: "cape", bonuses: { ...MELEE_ALL(4), ranged: 1, strength: 8 } },
  "avernic-treads-max": { slot: "feet", bonuses: { ...MELEE_ALL(5), ranged: 15, strength: 6, rangedStrength: 3 } },
  "ultor-ring": { slot: "ring", bonuses: { strength: 12 } },
  "bullet-arrow": ARROW,
  "field-arrow": ARROW,
  "blunt-arrow": ARROW,
  "barbed-arrow": ARROW,
};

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
