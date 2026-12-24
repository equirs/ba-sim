import type { Game } from "../game";
import { survivalPercent } from "./collector-level";
import { EGG_ITEMS, type EggItem } from "../items/items";
import type { Player } from "../player/player";
import { refusesRole } from "../commands/role-refusal";

const CONVERTS_TO: Record<EggItem, EggItem> = {
  "red-egg": "green-egg",
  "green-egg": "red-egg",
  "blue-egg": "green-egg",
};

/** Starts converting the player's eggs, which finishes next tick. */
export function startConverting(game: Game, player: Player): void {
  if (refusesRole(game, player, "collector", "Collector Converter")) {
    return;
  }
  if (EGG_ITEMS.every((egg) => player.inventory.count(egg) === 0)) {
    game.message("You don't have any red, green or blue eggs to convert.", player);
    return;
  }
  player.stop();
  player.activity = { kind: "convert", finishesOn: game.ticks + 1 };
  player.appearance.play("reach", game.ticks);
}

/** Converts every egg in the inventory at once. */
export function finishConverting(game: Game, player: Player): void {
  const held = EGG_ITEMS.map((egg) => [egg, player.inventory.count(egg)] as const);
  const percent = survivalPercent(game.options);
  const results: EggItem[] = [];
  let lost = false;
  for (const [egg, count] of held) {
    for (let i = 0; i < count; i++) {
      player.inventory.remove(egg);
      if (game.cannonRng.nextInt(100) < percent) {
        results.push(CONVERTS_TO[egg]);
      } else {
        lost = true;
      }
    }
  }
  results.forEach((egg) => player.inventory.add(egg));
  game.message(lost ? "Not all eggs survived the process..." : "You convert all of your eggs successfully!", player);
}
