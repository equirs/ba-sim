import type { Game } from "../game";
import type { Player } from "./player";
import { sameTile, type Tile } from "../tile";

/**
 * Updates phasing for the steps a player just took, in order. A step off a tile phases every other player still on it,
 * and the player's own step ends theirs. Players step in PID order, so a step off a tile that another player entered
 * earlier in the tick phases them.
 */
export function notePhasing(game: Game, mover: Player, from: Tile, steps: readonly Tile[]): void {
  if (steps.length === 0) {
    return;
  }
  // a running player also steps off the tile between, e.g. when running through a teammate
  for (const departed of [from, ...steps.slice(0, -1)]) {
    for (const { player } of game.participants) {
      if (player !== mover && sameTile(player.position, departed)) {
        player.phased = true;
      }
    }
  }
  mover.phased = false;
}
