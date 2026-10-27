import { describe, expect, it } from "vitest";
import { Game } from "./game";
import { findPath } from "./pathing";
import { tile } from "./tile";

describe("Game", () => {
  it("starts the defender on their wave 1-9 spawn tile", () => {
    const game = new Game({ wave: 1, seed: 1 });
    expect(game.player.position).toEqual(tile(33, 16));
    expect(game.map.isWalkable(game.player.position)).toBe(true);
  });

  it("applies a queued walk on the next tick", () => {
    const game = new Game({ wave: 1, seed: 1 });
    game.queue({ type: "walk", target: tile(33, 20) });
    expect(game.player.position).toEqual(tile(33, 16));
    game.tick();
    expect(game.player.position).toEqual(tile(33, 18));
  });

  it("toggles running on the next tick", () => {
    const game = new Game({ wave: 1, seed: 1 });
    game.queue({ type: "toggle-run" });
    expect(game.player.running).toBe(true);
    game.tick();
    expect(game.player.running).toBe(false);
  });

  it("can reach the tile north of the east trap", () => {
    // the trap is at (45, 34) in game coordinates
    const game = new Game({ wave: 1, seed: 1 });
    expect(findPath(game.map, game.player.position, tile(45, 35)).at(-1)).toEqual(tile(45, 35));
  });
});
