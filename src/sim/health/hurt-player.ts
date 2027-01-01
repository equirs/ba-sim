import type { Game } from "../game";
import { interfacesOf } from "../player/interfaces";
import type { Player } from "../player/player";
import type { PendingPlayerHit } from "./player-health";

/** Queues a hit on the player, which also closes their interfaces until it lands. */
export function hurtPlayer(game: Game, player: Player, hit: PendingPlayerHit): void {
  player.health.queue(hit);
  interfacesOf(game, player).queueBreak("hit", hit.landsOn);
}
