import type { Game } from "../game";
import { startSpring, type SpringUse } from "../items/healing-vial";
import { HEALER_SPRING, sceneryAt } from "../map/scenery";
import type { Player } from "../player/player";
import type { Target } from "./commands";

/** Runs a scenery op. Only the healer spring's do something, and others show a placeholder message. */
export function operateScenery(
  game: Game,
  player: Player,
  { tile: at, op }: Extract<Target, { kind: "scenery" }>,
): void {
  const name = sceneryAt(game.layout.scenery, at)?.name ?? "scenery";
  if (name === HEALER_SPRING) {
    startSpring(game, player, op as SpringUse);
  } else {
    game.message(`${op} ${name.toLowerCase()}: not in the sim yet.`, player);
  }
}
