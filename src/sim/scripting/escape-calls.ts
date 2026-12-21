import type { Game } from "../game";
import type { Runner } from "../penance/runners/runner";
import type { Player } from "../player/player";
import { inRenderDistance } from "../player/render-distance";

// every runner this far south escaped (7 of 7 in 2,400 waves), and the defender rarely has the cave itself in view
const ESCAPE_ROW = 21;
const ESCAPE_CALL = "raa";

/**
 * Tracks a defender's "raa" calls: one for each runner they see too far south to turn back, so the main doesn't force
 * the wave end, which would hold the runner's respawn back (user).
 */
export class EscapeCalls {
  readonly #called = new Set<Runner>();

  /** Returns the calls the player owes now. */
  due(game: Game, player: Player): string[] {
    const owed = game.runners.list.filter(
      (runner) =>
        !runner.dying &&
        !this.#called.has(runner) &&
        runner.position.y <= ESCAPE_ROW &&
        inRenderDistance(player.position, runner.position),
    );
    owed.forEach((runner) => this.#called.add(runner));
    return owed.length > 0 ? [ESCAPE_CALL] : [];
  }
}
