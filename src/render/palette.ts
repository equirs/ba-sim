import type { ItemKind } from "../sim/items";

export const PALETTE = {
  void: "#14110d",
  floor: "#6b5f47",
  object: "#2e2a24",
  grid: "rgba(0, 0, 0, 0.18)",
  zone: "rgba(0, 0, 0, 0.45)",
  wall: "#e8dfc8",
  hover: "rgba(255, 255, 255, 0.7)",
  // the tile the script editor points at
  editorTile: "#ffd43b",
  destination: "#ff3b30",
  landing: "#4ff0ff",
  player: "#4fa3ff",
  teammate: "#a8b3bf",
  trueTile: "#4ff0ff",
  // RuneLite's NPC Indicators default
  npcTrueTile: "#00ffff",
  healerTrueTile: "#00ff66",
  eggRed: "#d8352a",
  eggGreen: "#58c23a",
  goodFood: "#3fd46b",
  badFood: "#ff4d4d",
  mixedFood: "#ffd43b",
  trap: "#c9b48a",
  trapDamaged: "#ffff00",
  trapBroken: "#ff4d4d",
  dispenser: "#4f7dff",
  healerDispenser: "#3fb56b",
  healer: "#2fa34d",
  healerDying: "#34493a",
  label: "#000000",
  runner: "#ff8c1a",
  runnerDying: "#8a8a8a",
  runnerPath: "rgba(255, 140, 26, 0.6)",
  runnerTarget: "#3fd46b",
  runnerState: "#ffffff",
  // a runner's cycle tick when it searched for food or will next tick, and its predicted eat by the crash that sets off
  runnerSearching: "#3fd46b",
  runnerSearchingNext: "#ffd84d",
  hardCrash: "#ff5c5c",
  softCrash: "#3fd46b",
  multiTick: "#5ca8ff",
  speech: "#ffff00",
} as const;

// keeps the LOS shading faint, since it covers much of the arena
export const LOS_OPACITY = 0.12;

export const ITEM_COLORS: Record<ItemKind, string> = {
  crackers: "#d9a441",
  tofu: "#f2efe6",
  worms: "#d87a8f",
  "poisoned-tofu": "#b6d7a8",
  "poisoned-worms": "#a4c639",
  "poisoned-meat": "#7fa650",
  horn: "#c9b48a",
  "healer-horn": "#c9b48a",
  "red-egg": "#d8352a",
  "green-egg": "#58c23a",
  "blue-egg": "#3a7fd8",
  vial: "#9fc5e8",
  logs: "#8b5a2b",
  hammer: "#9aa0a6",
};
