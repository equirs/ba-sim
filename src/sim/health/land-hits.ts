import { recordHits, recordRegen, unhurtHitpoints } from "../log/wave-log";
import type { Game } from "../game";
import { breakForHits } from "../player/interfaces";

/** The ticks a dying player's death animation plays before the wave stops. */
export const DEATH_TICKS = 4;

/**
 * Lands each player's hits for the tick. Splats break the player's interfaces, but a locator orb's only closes the
 * interface the scroller's queue opens next. A player at 0 hitpoints dies, which fails the wave.
 */
export function landPlayerHits(game: Game): void {
  for (const { player } of game.participants) {
    const before = unhurtHitpoints(game, player);
    const landed = player.health.land(game.ticks);
    recordRegen(game, player, before);
    recordHits(game, player);
    breakForHits(game, player, landed);
    if (player.health.diedOn === game.ticks) {
      player.stop();
      player.appearance.animation = null;
      game.message("Oh dear, you are dead!", player);
      game.failedOn ??= game.ticks;
    }
  }
}
