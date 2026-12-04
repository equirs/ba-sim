import type { Game, Role } from "../game";
import type { Player } from "../player/player";

/** Returns whether the server refuses a role's machine to the player, and sends the refusal if so. */
export function refusesRole(game: Game, player: Player, role: Role, name: string): boolean {
  if (game.roleOf(player) === role) {
    return false;
  }
  // the user recalled the message's wording; it's unchecked against the game
  game.message(`You must be the ${role} to use the ${name}.`, player);
  return true;
}
