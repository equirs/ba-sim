import type { Game } from "../../game";
import { testGame } from "../../test-game";
import { tile } from "../../tile";
import type { Healer } from "./healer";

const SPAWN_CHECK = 10;

// ticks the game until the tick number
export function tickUntil(game: Game, tick: number): void {
  while (game.ticks < tick) {
    game.tick();
  }
}

// places a defender far from the spawn and out of its sight, so healers stay idle unless a test moves them
export function hiddenDefender(wave = 1): Game {
  const { game } = testGame({ wave });
  game.defender.position = tile(16, 16);
  return game;
}

export function firstHealer(game: Game): Healer {
  tickUntil(game, SPAWN_CHECK);
  return game.healers.list[0]!;
}
