import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { PALETTE } from "./palette";
import { teammateTiles } from "./tile-indicators";

describe("teammateTiles", () => {
  it("outlines each teammate's true tile in their role's color, leaving out the player", () => {
    const { game } = testGame();
    const healer = game.addPlayer(tile(30, 30), "healer", new InputQueue());
    game.addPlayer(tile(31, 30), "collector", new InputQueue());
    expect(teammateTiles(game, healer)).toEqual([
      { tile: tile(33, 16), color: PALETTE.defenderTile },
      { tile: tile(31, 30), color: PALETTE.collectorTile },
    ]);
  });
});
