import type { Game } from "../game";

/** The ticks a dying player's death animation plays before the wave stops. */
export const DEATH_TICKS = 4;

/**
 * Lands each player's hits for the tick. Any splat on the scroller dismisses a lone open interface (user), and a player
 * at 0 hitpoints dies, which fails the wave.
 */
export function landPlayerHits(game: Game): void {
  for (const { player, scroller } of game.participants) {
    const splatted = player.health.land(game.ticks);
    if (splatted && scroller) {
      game.schedule.dismissOpenInterface(game.ticks);
    }
    if (player.health.diedOn === game.ticks) {
      player.stop();
      player.animation = null;
      game.message("Oh dear, you are dead!", player);
      game.failedOn ??= game.ticks;
    }
  }
}
