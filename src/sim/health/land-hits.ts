import { recordHits, recordRegen, unhurtHitpoints } from "../log/wave-log";
import type { Game } from "../game";
import { interfaceHoldsAction, interfacesOf, queueHeld } from "../player/interfaces";

/** The ticks a dying player's death animation plays before the wave stops. */
export const DEATH_TICKS = 4;

/** Holds the poison of players who end the tick busy or with an interface open, so it lands the tick after. */
export function holdPoison(game: Game): void {
  game.participants
    .filter(({ player }) => player.activity !== null || interfaceHoldsAction(game, player))
    .forEach(({ player }) => player.health.poison.hold(game.ticks));
}

/**
 * Lands each player's hits for the tick, which wait for a busy player to finish. Poison breaks their interfaces as it
 * lands, while attacks do from the tick they're dealt. A player at 0 hitpoints dies, which fails the wave.
 */
export function landPlayerHits(game: Game): void {
  for (const { player } of game.participants) {
    const before = unhurtHitpoints(game, player);
    const landed = player.health.land(game.ticks, queueHeld(game, player));
    recordRegen(game, player, before);
    recordHits(game, player);
    if (landed.some(({ style }) => style === "poison")) {
      interfacesOf(game, player).queueBreak("poison", game.ticks);
    }
    if (player.health.diedOn === game.ticks) {
      player.stop();
      player.appearance.animation = null;
      game.message("Oh dear, you are dead!", player);
      game.failedOn ??= game.ticks;
    }
  }
}
