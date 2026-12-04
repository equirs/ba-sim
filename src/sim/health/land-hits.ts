import type { Game } from "../game";

/** The ticks a dying player's death animation plays before the wave stops. */
export const DEATH_TICKS = 4;

/**
 * Lands each player's hits for the tick. Any splat on the scroller breaks their open interface (user), but a locator orb's
 * only closes the interface their queue opens next. A player at 0 hitpoints dies, which fails the wave.
 */
export function landPlayerHits(game: Game): void {
  for (const { player, scroller } of game.participants) {
    const landed = player.health.land(game.ticks);
    if (scroller && landed.some(({ fromOrb }) => fromOrb !== true)) {
      game.schedule.breakInterface(game.ticks);
    }
    if (player.health.diedOn === game.ticks) {
      player.stop();
      player.appearance.animation = null;
      game.message("Oh dear, you are dead!", player);
      game.failedOn ??= game.ticks;
    }
  }
}
