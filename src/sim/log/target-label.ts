import type { Target, UseOn } from "../commands/commands";
import type { Game } from "../game";
import { isFood, ITEM_NAMES, type ItemKind } from "../items/items";
import { sceneryAt } from "../map/scenery";

// targets with a fixed label
const FIXED_LABELS = {
  launcher: "Shoot",
  hopper: "Load hopper",
  converter: "Convert",
  "attacker-dispenser": "Take-Arrows",
};

/** Returns what operating the target does, with the menu's op names, e.g. "Take tofu". */
export function targetLabel(game: Game, target: Target): string {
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

/** Returns the item's name in lowercase, e.g. "poisoned tofu". */
export const itemName = (item: ItemKind): string => ITEM_NAMES[item].toLowerCase();

/** Returns "good " or "bad " for food by whether it matched the call as it dropped, or nothing for other items. */
export const foodQuality = ({ kind, good }: { readonly kind: ItemKind; readonly good: boolean }): string =>
  isFood(kind) ? (good ? "good " : "bad ") : "";
