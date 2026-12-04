import type { Game } from "../game";
import { ARROWS } from "../items/items";
import type { Player } from "../player/player";

const ARROWS_PER_TAKE = 300;

/**
 * Takes the attacker's arrows from their item machine, once, while the player holds none, with the stock animation
 * (logs). Returns whether the player took any.
 */
export function takeArrows(game: Game, player: Player): boolean {
  if (player.equipment.ammo !== null || ARROWS.some((arrow) => player.inventory.count(arrow) > 0)) {
    return false;
  }
  ARROWS.forEach((arrow) => player.inventory.add(arrow, ARROWS_PER_TAKE));
  player.appearance.play("stock", game.ticks);
  game.message("You take a selection of arrows from the dispenser.", player);
  return true;
}
