import { describe, expect, it } from "vitest";
import { HAMMER_SPAWN, LOG_SPAWNS } from "./arena-layout";
import { findPath } from "./pathing";
import { testGame } from "./test-game";
import { tile } from "./tile";

function tickTo(game: ReturnType<typeof testGame>["game"], tick: number): void {
  while (game.ticks < tick) {
    game.tick();
  }
}

describe("Game", () => {
  it("starts the defender on their spawn tile holding the horn", () => {
    const { game } = testGame();
    expect(game.defender.position).toEqual(tile(33, 16));
    expect(game.defender.inventory.slots[0]).toBe("horn");
  });

  it("applies a queued walk on the next tick", () => {
    const { game, input } = testGame();
    input.push({ type: "walk", target: tile(33, 20) });
    expect(game.defender.position).toEqual(tile(33, 16));
    game.tick();
    expect(game.defender.position).toEqual(tile(33, 18));
  });

  it("toggles running on the next tick", () => {
    const { game, input } = testGame();
    input.push({ type: "toggle-run" });
    game.tick();
    expect(game.defender.running).toBe(false);
  });

  it("can reach the tile north of the east trap", () => {
    const { game } = testGame();
    expect(findPath(game.map, game.defender.position, tile(45, 35)).at(-1)).toEqual(tile(45, 35));
  });

  it("changes the call to another food every 50 ticks", () => {
    const { game } = testGame();
    const first = game.call;
    tickTo(game, 50);
    expect(game.call).toBe(first);
    game.tick();
    expect(game.call).not.toBe(first);
  });

  it("respawns taken logs on the next spawn tick", () => {
    const { game } = testGame();
    const spawn = LOG_SPAWNS[0];
    game.ground.takeOldest(spawn, "logs");
    tickTo(game, 9);
    expect(game.ground.at(spawn)).toEqual([]);
    game.tick();
    expect(game.ground.at(spawn).map((item) => item.kind)).toEqual(["logs"]);
  });

  it("puts a hammer on the floor only when it isn't equipped", () => {
    expect(testGame().game.ground.at(HAMMER_SPAWN)).toEqual([]);
    expect(testGame({ hammerEquipped: false }).game.ground.at(HAMMER_SPAWN)).toHaveLength(1);
  });
});
