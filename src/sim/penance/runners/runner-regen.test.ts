import { expect, it } from "vitest";
import { DEALT_POISON } from "../hits";
import type { Game } from "../../game";
import { testGame } from "../../test-game";

function tickTo(game: Game, tick: number): void {
  while (game.ticks < tick) {
    game.tick();
  }
}

it("heals a hurt runner by 1 every 100 ticks, from a tick after its spawn", () => {
  const { game } = testGame({ runnerMovements: ["w"] });
  tickTo(game, 20);
  const runner = game.runners.list[0]!;
  runner.takeHit(3, game.ticks, DEALT_POISON);
  tickTo(game, runner.spawnedOn + 100);
  expect(runner.hitpoints).toBe(2);
  game.tick();
  expect(runner.hitpoints).toBe(3);
  tickTo(game, runner.spawnedOn + 201);
  expect(runner.hitpoints).toBe(4);
});
