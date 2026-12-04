import type { Game } from "../sim/game";
import type { Player } from "../sim/player/player";

/** When the views draw the 8x8 chunk lines, which runners search food by. */
export type ChunkLines = "defender" | "always" | "never";

/** Returns whether the views draw chunk lines for the player you play. */
export function showsChunkLines(mode: ChunkLines, game: Game, player: Player): boolean {
  return mode === "always" || (mode === "defender" && game.roleOf(player) === "defender");
}
