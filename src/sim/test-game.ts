import { InputQueue } from "./controller";
import { Game } from "./game";
import type { GameOptions } from "./game-options";

/** Builds a game driven by an input queue, for tests. */
export function testGame(options: Partial<GameOptions> = {}): { game: Game; input: InputQueue } {
  const input = new InputQueue();
  const game = new Game(
    { wave: 1, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements: [], ...options },
    input,
  );
  return { game, input };
}
