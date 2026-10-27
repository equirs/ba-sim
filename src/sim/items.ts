export const FOODS = ["crackers", "tofu", "worms"] as const;

export type Food = (typeof FOODS)[number];
export type ItemKind = Food | "horn" | "logs" | "hammer";

export const ITEM_NAMES: Record<ItemKind, string> = {
  crackers: "Crackers",
  tofu: "Tofu",
  worms: "Worms",
  horn: "Horn",
  logs: "Logs",
  hammer: "Hammer",
};

export function isFood(kind: ItemKind): kind is Food {
  return (FOODS as readonly string[]).includes(kind);
}
