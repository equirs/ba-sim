export const FOODS = ["crackers", "tofu", "worms"] as const;

export type Food = (typeof FOODS)[number];
/** The healer's foods, in the order the healer dispenser hands them out. */
export const POISON_FOODS = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"] as const;
export type PoisonFood = (typeof POISON_FOODS)[number];
/** What the healer dispenser's Take options hand out. */
export type HealerStock = PoisonFood | "vial";

/** The healing vial by how many doses it holds, from empty to full. */
export const VIALS = ["vial", "vial-1", "vial-2", "vial-3", "vial-4"] as const;
export type Vial = (typeof VIALS)[number];

/** The eggs a collector carries to the hopper. */
export const EGG_ITEMS = ["red-egg", "green-egg", "blue-egg"] as const;
export type EggItem = (typeof EGG_ITEMS)[number];

/** The attacker's arrows, which the item machine gives as a set. */
export const ARROWS = ["bullet-arrow", "field-arrow", "blunt-arrow", "barbed-arrow"] as const;
export type Arrow = (typeof ARROWS)[number];

/** The attacker's weapons. */
export const WEAPONS = [
  "3rd-age-bow",
  "venator-bow",
  "dark-bow",
  "magic-shortbow-i",
  "dragon-claws",
  "burning-claws",
  "toxic-blowpipe",
  "scorching-bow",
] as const;
export type WeaponKind = (typeof WEAPONS)[number];

/** The attacker's worn gear, other than weapons and arrows. */
export const ARMOUR = [
  "void-ranger-helm",
  "void-melee-helm",
  "elite-void-top",
  "elite-void-robe",
  "void-knight-top",
  "void-knight-robe",
  "void-knight-gloves",
  "ferocious-gloves",
  "amulet-of-rancour",
  "necklace-of-rupture",
  "amulet-of-torture",
  "necklace-of-anguish",
  "amulet-of-fury",
  "infernal-max-cape",
  "fire-max-cape",
  "dizanas-max-cape",
  "avas-assembler",
  "avernic-treads-max",
  "primordial-boots",
  "pegasian-boots",
  "dragon-boots",
  "ranger-boots",
  "ultor-ring",
  "venator-ring",
  "archers-ring-i",
  "berserker-ring-i",
] as const;
export type ArmourKind = (typeof ARMOUR)[number];

/** The items a player brings for the jogre bones step, which burning the bones moves them a tile. */
export const BONES_KIT = ["kebbit-claws", "black-dhide-vambraces", "tinderbox", "jogre-bones"] as const;
export type BonesKitItem = (typeof BONES_KIT)[number];

/** The inventory slot of each bones kit item, from 0 at the top left, 4 to a row. */
export const BONES_KIT_SLOTS: Readonly<Record<BonesKitItem, number>> = {
  "kebbit-claws": 4,
  "jogre-bones": 5,
  "black-dhide-vambraces": 8,
  tinderbox: 9,
};

/** The scroller's forcing items, whose interfaces hold the wave's checks. */
export const FORCING_ITEMS = ["scrawled-note", "translated-note", "stone-tablet"] as const;
export type ForcingItem = (typeof FORCING_ITEMS)[number];

/**
 * The skillcapes a main carries, trimmed since every player has 99s, and the achievement diary cape, whose Skill Cape
 * emote also stalls the scroller. Longest stall first, as the loadout window lists them.
 */
export const SKILLCAPES = [
  "achievement-cape",
  "cooking-cape",
  "smithing-cape",
  "woodcutting-cape",
  "strength-cape",
  "herblore-cape",
  "crafting-cape",
  "construction-cape",
  "prayer-cape",
  "ranging-cape",
  "agility-cape",
  "magic-cape",
] as const;
export type Skillcape = (typeof SKILLCAPES)[number];

/** The shields whose Wield stalls the player a tick. */
export const STALL_SHIELDS = ["mind-shield", "elemental-shield"] as const;
export type StallShield = (typeof STALL_SHIELDS)[number];

/** The items whose own option starts a stall: Drink, Study, Preach and Scan. */
export const STALL_ITEMS = ["shrink-me-quick", "nuffs-certificate", "book-of-egg", "commorb-v2"] as const;
export type StallItem = (typeof STALL_ITEMS)[number];

/** The boosting potions, each listed by dose from 4 down to 1. */
export const POTIONS = {
  "divine-super-combat": [
    "divine-super-combat-4",
    "divine-super-combat-3",
    "divine-super-combat-2",
    "divine-super-combat-1",
  ],
  "divine-ranging": ["divine-ranging-4", "divine-ranging-3", "divine-ranging-2", "divine-ranging-1"],
} as const;
export type PotionKind = keyof typeof POTIONS;
export type PotionDose = (typeof POTIONS)[PotionKind][number];
const POTION_DOSES: readonly ItemKind[] = Object.values(POTIONS).flat();

/** Items worn in an equipment slot. The Book of Egg is also a stall item, by its Preach. */
export type GearKind = WeaponKind | ArmourKind | Skillcape | StallShield | Arrow | "book-of-egg";

export type ItemKind =
  | GearKind
  | Food
  | PoisonFood
  | "horn"
  | "healer-horn"
  | Vial
  | "logs"
  | "hammer"
  | EggItem
  | "attacker-horn"
  | "collector-horn"
  | "collection-bag"
  | BonesKitItem
  | ForcingItem
  | "locator-orb"
  | StallItem
  | PotionDose
  | "empty-vial"
  | "ba-scroll"
  | "explorers-ring-4"
  | "imcando-hammer"
  | "pet-rock";

export const ITEM_NAMES: Record<ItemKind, string> = {
  crackers: "Crackers",
  tofu: "Tofu",
  worms: "Worms",
  "poisoned-tofu": "Poisoned tofu",
  "poisoned-worms": "Poisoned worms",
  "poisoned-meat": "Poisoned meat",
  horn: "Defender horn",
  "healer-horn": "Healer horn",
  vial: "Healing vial",
  "vial-1": "Healing vial(1)",
  "vial-2": "Healing vial(2)",
  "vial-3": "Healing vial(3)",
  "vial-4": "Healing vial(4)",
  logs: "Logs",
  hammer: "Hammer",
  "red-egg": "Red egg",
  "green-egg": "Green egg",
  "blue-egg": "Blue egg",
  "bullet-arrow": "Bullet arrow",
  "field-arrow": "Field arrow",
  "blunt-arrow": "Blunt arrow",
  "barbed-arrow": "Barbed arrow",
  "attacker-horn": "Attacker horn",
  "collector-horn": "Collector horn",
  "3rd-age-bow": "3rd age bow",
  "venator-bow": "Venator bow",
  "dark-bow": "Dark bow",
  "magic-shortbow-i": "Magic shortbow (i)",
  "dragon-claws": "Dragon claws",
  "burning-claws": "Burning claws",
  "toxic-blowpipe": "Toxic blowpipe",
  "scorching-bow": "Scorching bow",
  "void-ranger-helm": "Void ranger helm",
  "void-melee-helm": "Void melee helm",
  "elite-void-top": "Elite void top",
  "elite-void-robe": "Elite void robe",
  "void-knight-gloves": "Void knight gloves",
  "amulet-of-rancour": "Amulet of rancour",
  "necklace-of-rupture": "Necklace of rupture",
  "infernal-max-cape": "Infernal max cape",
  "avernic-treads-max": "Avernic treads (max)",
  "ultor-ring": "Ultor ring",
  "ferocious-gloves": "Ferocious gloves",
  "amulet-of-torture": "Amulet of torture",
  "necklace-of-anguish": "Necklace of anguish",
  "fire-max-cape": "Fire max cape",
  "dizanas-max-cape": "Dizana's max cape",
  "primordial-boots": "Primordial boots",
  "pegasian-boots": "Pegasian boots",
  "venator-ring": "Venator ring",
  "void-knight-top": "Void knight top",
  "void-knight-robe": "Void knight robe",
  "amulet-of-fury": "Amulet of fury",
  "avas-assembler": "Ava's assembler",
  "dragon-boots": "Dragon boots",
  "ranger-boots": "Ranger boots",
  "archers-ring-i": "Archers ring (i)",
  "berserker-ring-i": "Berserker ring (i)",
  "collection-bag": "Collection bag",
  "kebbit-claws": "Kebbit claws",
  "black-dhide-vambraces": "Black d'hide vambraces",
  tinderbox: "Tinderbox",
  "jogre-bones": "Jogre bones",
  "scrawled-note": "Scrawled note",
  "translated-note": "Translated note",
  "stone-tablet": "Stone tablet",
  "locator-orb": "Locator orb",
  "achievement-cape": "Achievement diary cape (t)",
  "cooking-cape": "Cooking cape(t)",
  "smithing-cape": "Smithing cape(t)",
  "woodcutting-cape": "Woodcut. cape(t)",
  "strength-cape": "Strength cape(t)",
  "herblore-cape": "Herblore cape(t)",
  "ranging-cape": "Ranging cape(t)",
  "magic-cape": "Magic cape(t)",
  "crafting-cape": "Crafting cape(t)",
  "construction-cape": "Construct. cape(t)",
  "prayer-cape": "Prayer cape(t)",
  "agility-cape": "Agility cape(t)",
  "mind-shield": "Mind shield",
  "elemental-shield": "Elemental shield",
  "shrink-me-quick": "Shrink-me-quick",
  "nuffs-certificate": "Nuff's certificate",
  "book-of-egg": "Book of Egg",
  "commorb-v2": "Commorb v2",
  "pet-rock": "Pet rock",
  "divine-super-combat-4": "Divine super combat potion(4)",
  "divine-super-combat-3": "Divine super combat potion(3)",
  "divine-super-combat-2": "Divine super combat potion(2)",
  "divine-super-combat-1": "Divine super combat potion(1)",
  "divine-ranging-4": "Divine ranging potion(4)",
  "divine-ranging-3": "Divine ranging potion(3)",
  "divine-ranging-2": "Divine ranging potion(2)",
  "divine-ranging-1": "Divine ranging potion(1)",
  "empty-vial": "Vial",
  "ba-scroll": "Scroll",
  "explorers-ring-4": "Explorer's ring 4",
  "imcando-hammer": "Imcando hammer",
};

/** Returns the called item to highlight in the inventory, which leaves out eggs since they are only taken off the floor. */
export function inventoryCall(called: ItemKind | null): ItemKind | null {
  return called !== null && isEgg(called) ? null : called;
}

export function isEgg(kind: ItemKind): kind is EggItem {
  return (EGG_ITEMS as readonly string[]).includes(kind);
}

export function isFood(kind: ItemKind): kind is Food {
  return (FOODS as readonly string[]).includes(kind);
}

export function isVial(kind: ItemKind): kind is Vial {
  return (VIALS as readonly string[]).includes(kind);
}

export function isPoisonFood(kind: ItemKind): kind is PoisonFood {
  return (POISON_FOODS as readonly string[]).includes(kind);
}

export function isArrow(kind: ItemKind): kind is Arrow {
  return (ARROWS as readonly string[]).includes(kind);
}

export function isGear(kind: ItemKind): kind is GearKind {
  return (
    isArrow(kind) ||
    [...WEAPONS, ...ARMOUR, ...SKILLCAPES, ...STALL_SHIELDS, "book-of-egg"].some((gear) => gear === kind)
  );
}

export function isStallShield(kind: ItemKind): kind is StallShield {
  return (STALL_SHIELDS as readonly string[]).includes(kind);
}

export function isSkillcape(kind: ItemKind): kind is Skillcape {
  return (SKILLCAPES as readonly string[]).includes(kind);
}

export function isStallItem(kind: ItemKind): kind is StallItem {
  return (STALL_ITEMS as readonly string[]).includes(kind);
}

export function isPotion(kind: ItemKind): kind is PotionDose {
  return POTION_DOSES.includes(kind);
}

export function isForcingItem(kind: ItemKind): kind is ForcingItem {
  return (FORCING_ITEMS as readonly string[]).includes(kind);
}

/** Returns whether the item stacks in one slot, as the attacker's arrows do. */
export function isStackable(kind: ItemKind): boolean {
  return isArrow(kind);
}

/** Returns whether the item is worn rather than wielded, so its menu says Wear. */
export function isArmour(kind: ItemKind): kind is ArmourKind | Skillcape {
  return (ARMOUR as readonly string[]).includes(kind) || isSkillcape(kind);
}
