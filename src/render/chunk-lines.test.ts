import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { showsChunkLines } from "./chunk-lines";

describe("showsChunkLines", () => {
  const { game } = testGame();
  const healer = game.addPlayer(tile(30, 30), "healer", new InputQueue());

  it("shows them only to the defender by default", () => {
    expect(showsChunkLines("defender", game, game.defender)).toBe(true);
    expect(showsChunkLines("defender", game, healer)).toBe(false);
  });

  it("shows them to every role, or to none", () => {
    expect(showsChunkLines("always", game, healer)).toBe(true);
    expect(showsChunkLines("never", game, game.defender)).toBe(false);
  });
});
