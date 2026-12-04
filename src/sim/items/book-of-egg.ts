import type { Game } from "../game";
import type { Player } from "../player/player";

/** The lines a Preach from the Book of Egg forces over the player's head, from the wiki. */
export const PREACH_LINES = [
  "All eggs doth shine glory upon the world,",
  "A golden yolk, the finest shell.",
  "Easter's majesty, of this I now yell!",
] as const;

// stand-in, not logged: a line every 2 ticks from the Preach, as the wiki gives no timing
const LINE_TICKS = 2;

/** Forces the preach line due this tick, if the player is preaching. */
export function preach(game: Game, player: Player): void {
  const { activity } = player;
  if (activity?.kind !== "stall" || activity.stall !== "book-of-egg") {
    return;
  }
  const since = game.ticks - activity.startedOn;
  const line = since % LINE_TICKS === 0 ? PREACH_LINES[since / LINE_TICKS] : undefined;
  if (line !== undefined) {
    game.messages.push({ tick: game.ticks, text: line, to: null, from: player, forced: true });
  }
}
