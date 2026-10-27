import type { ItemKind } from "../sim/items";

export const PALETTE = {
  void: "#14110d",
  floor: "#6b5f47",
  object: "#2e2a24",
  grid: "rgba(0, 0, 0, 0.18)",
  zone: "rgba(0, 0, 0, 0.45)",
  wall: "#e8dfc8",
  hover: "rgba(255, 255, 255, 0.7)",
  destination: "#ff3b30",
  player: "#4fa3ff",
  trueTile: "#4ff0ff",
  goodFood: "#3fd46b",
  badFood: "#ff4d4d",
  mixedFood: "#ffd43b",
  trap: "#c9b48a",
  trapBroken: "#ff4d4d",
  dispenser: "#4f7dff",
  label: "#000000",
} as const;

export const ITEM_COLORS: Record<ItemKind, string> = {
  crackers: "#d9a441",
  tofu: "#f2efe6",
  worms: "#d87a8f",
  horn: "#c9b48a",
  logs: "#8b5a2b",
  hammer: "#9aa0a6",
};
