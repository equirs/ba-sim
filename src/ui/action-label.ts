import type { Target, UseOn } from "../sim/commands/commands";
import type { Game } from "../sim/game";
import { ITEM_NAMES, type ItemKind } from "../sim/items/items";
import { sceneryAt } from "../sim/map/scenery";
import type { Player } from "../sim/player/player";
import type { StallName } from "../sim/wave/stalls";

// targets with a fixed label
const FIXED_LABELS = {
  launcher: "Shoot",
  hopper: "Load hopper",
  converter: "Convert",
  "attacker-dispenser": "Take-Arrows",
};

/** Returns what the player is doing, e.g. "Repairing East trap" or "Shoot red → healer", with the menu's op names. */
export function actionLabel(game: Game, player: Player): string {
  const { activity } = player;
  switch (activity?.kind) {
    case "repair":
      return `Repairing ${activity.trap.name}`;
    case "stall":
      return stallLabel(activity.stall);
    case "shoot":
      return `Shoot ${activity.color} → ${activity.at}`;
    case "convert":
      return "Converting";
  }
  if (player.launcher !== null) {
    return "Launcher menu";
  }
  if (player.interaction !== null) {
    return interactionLabel(game, player.interaction);
  }
  if (player.path.length === 0) {
    return "–";
  }
  return player.running ? "Running" : "Walking";
}

function interactionLabel(game: Game, target: Target): string {
  switch (target.kind) {
    case "ground-item":
      return `Take ${itemName(target.item)}`;
    case "dispenser":
    case "healer-dispenser":
      return dispenserLabel(target.take);
    case "trap":
      return `Fix ${game.traps[target.trap].name}`;
    case "healer":
      return `Use ${itemName(target.food)} → healer`;
    case "attack":
      return `Attack ${target.npc}`;
    case "use":
      return `Use ${itemName(target.item)} → ${useOnName(game, target.on)}`;
    case "scenery":
      return `${target.op} ${sceneryAt(game.layout.scenery, target.tile)?.name ?? "object"}`;
    case "cast":
      return `${target.spell} → ${target.npc.kind}`;
    default:
      return FIXED_LABELS[target.kind];
  }
}

function dispenserLabel(take: ItemKind | undefined): string {
  return take === undefined ? "Stock-Up" : `Take ${itemName(take)}`;
}

function useOnName(game: Game, on: UseOn): string {
  switch (on.kind) {
    case "ground-item":
      return itemName(on.item);
    case "trap":
      return game.traps[on.trap].name;
    case "player":
      return game.participants[on.index]?.name ?? "player";
    case "object":
      return on.name;
    default:
      return on.kind.replaceAll("-", " ");
  }
}

const itemName = (item: ItemKind) => ITEM_NAMES[item].toLowerCase();

/** Returns the stall's name as the panel writes it, e.g. "Herblore cape". */
export function stallLabel(name: StallName): string {
  const words = name.replaceAll("-", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
