import type { NpcRef } from "../commands/spells";
import { sameNpc } from "../commands/spells";
import type { Game } from "../game";
import type { Player } from "../player/player";
import { sameTile, type Tile } from "../tile";

/**
 * Returns whether the NPC can't path this tick: a player who last cast at it stands under it while red clicking (the
 * def guide's "Red clicks"). Red clicking means pathing to an interact click's target, or having made one last tick.
 */
export function heldByRedClick(game: Game, npc: NpcRef, at: Tile): boolean {
  return game.participants.some(
    ({ player }) => sameNpc(player.castAt, npc) && sameTile(player.position, at) && redClicking(player, game.ticks),
  );
}

// an inventory click drops the interaction once this tick's NPCs have moved, but already ends the red click
function redClicking(player: Player, tick: number): boolean {
  if (player.dropsInteraction || player.redClickedOn === null) {
    return false;
  }
  const pathing = player.interaction !== null && player.destination !== null;
  return pathing || player.redClickedOn === tick - 1;
}
