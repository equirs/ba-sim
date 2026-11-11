import type { Game } from "../game";
import { ARROWS } from "../items";
import type { Player } from "../player";

const ARROWS_PER_TAKE = 300;

/** Takes the attacker's arrows from their item machine, once, while the player holds none. */
export function takeArrows(game: Game, player: Player): void {
  if (player.equipment.ammo === null && ARROWS.every((arrow) => player.inventory.count(arrow) === 0)) {
    ARROWS.forEach((arrow) => player.inventory.add(arrow, ARROWS_PER_TAKE));
    game.message("You take a selection of arrows from the dispenser.", player);
  }
}
