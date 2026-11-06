export const FOODS = ["crackers", "tofu", "worms"] as const;

export type Food = (typeof FOODS)[number];
/** The healer's foods, in the order the healer dispenser hands them out. */
export const POISON_FOODS = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"] as const;
export type PoisonFood = (typeof POISON_FOODS)[number];
/** What the healer dispenser's Take options hand out. */
export type HealerStock = PoisonFood | "vial";

/** The eggs a collector carries to the hopper. */
export const EGG_ITEMS = ["red-egg", "green-egg", "blue-egg"] as const;
export type EggItem = (typeof EGG_ITEMS)[number];

export type ItemKind = Food | PoisonFood | "horn" | "healer-horn" | "vial" | "logs" | "hammer" | EggItem;

export const ITEM_NAMES: Record<ItemKind, string> = {
  crackers: "Crackers",
  tofu: "Tofu",
  worms: "Worms",
  "poisoned-tofu": "Poisoned tofu",
  "poisoned-worms": "Poisoned worms",
  "poisoned-meat": "Poisoned meat",
  horn: "Horn",
  "healer-horn": "Healer horn",
  vial: "Healing vial",
  logs: "Logs",
  hammer: "Hammer",
  "red-egg": "Red egg",
  "green-egg": "Green egg",
  "blue-egg": "Blue egg",
};

export function isFood(kind: ItemKind): kind is Food {
  return (FOODS as readonly string[]).includes(kind);
}

export function isPoisonFood(kind: ItemKind): kind is PoisonFood {
  return (POISON_FOODS as readonly string[]).includes(kind);
}
