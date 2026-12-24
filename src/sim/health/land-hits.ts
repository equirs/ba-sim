import { recordHits, recordRegen } from "../log/wave-log";
import type { Game } from "../game";
import type { PendingPlayerHit } from "./player-health";

/** The ticks a dying player's death animation plays before the wave stops. */
export const DEATH_TICKS = 4;

/**
 * Lands each player's hits for the tick. Splats on the scroller break their interfaces, but a locator orb's only closes
 * the interface their queue opens next. A player at 0 hitpoints dies, which fails the wave.
 */
export function landPlayerHits(game: Game): void {
  for (const { player, scroller } of game.participants) {
    const before = player.health.hitpoints;
    const landed = player.health.land(game.ticks);
    recordRegen(game, player, before);
    recordHits(game, player);
    if (scroller) {
      breakInterfaces(game, landed);
    }
    if (player.health.diedOn === game.ticks) {
      player.stop();
      player.appearance.animation = null;
      game.message("Oh dear, you are dead!", player);
      game.failedOn ??= game.ticks;
    }
  }
}

function breakInterfaces(game: Game, landed: readonly PendingPlayerHit[]): void {
  const shots = landed.flatMap(({ rangedFiredOn }) => rangedFiredOn ?? []);
  if (shots.length > 0) {
    game.schedule.clearInterfaces(game.ticks, Math.max(...shots));
  } else if (landed.some(({ fromOrb }) => fromOrb !== true)) {
    game.schedule.breakInterface(game.ticks);
  }
}
