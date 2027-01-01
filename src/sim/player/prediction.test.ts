import { describe, expect, it } from "vitest";
import { previewMovement } from "./prediction";
import { testGame } from "../test-game";
import { tile } from "../tile";

describe("previewMovement", () => {
  it("lands on every other tile when running", () => {
    const { game } = testGame();
    const preview = previewMovement(game, game.defender, [{ type: "walk", target: tile(33, 21) }]);
    expect(preview.destination).toEqual(tile(33, 21));
    expect(preview.landings).toEqual([tile(33, 18), tile(33, 20), tile(33, 21)]);
  });

  it("lands on every tile when a pending toggle turns running off", () => {
    const { game } = testGame();
    const preview = previewMovement(game, game.defender, [
      { type: "walk", target: tile(33, 19) },
      { type: "toggle-run" },
    ]);
    expect(preview.landings).toEqual([tile(33, 17), tile(33, 18), tile(33, 19)]);
  });

  it("lands on every tile for a ctrl-click with run on", () => {
    const { game } = testGame();
    const preview = previewMovement(game, game.defender, [{ type: "walk", target: tile(33, 19), ctrl: true }]);
    expect(preview.landings).toEqual([tile(33, 17), tile(33, 18), tile(33, 19)]);
  });

  it("shows the current path when nothing is pending, and a pending click replaces it", () => {
    const { game, input } = testGame();
    input.push({ type: "walk", target: tile(33, 26) });
    game.tick();
    expect(previewMovement(game, game.defender, []).destination).toEqual(tile(33, 26));
    expect(previewMovement(game, game.defender, [{ type: "walk", target: tile(30, 18) }]).destination).toEqual(
      tile(30, 18),
    );
  });

  it("drops the destination for an emote", () => {
    const { game } = testGame();
    const preview = previewMovement(game, game.defender, [
      { type: "walk", target: tile(33, 18) },
      { type: "emote", emote: "zombie-hand" },
    ]);
    expect(preview.destination).toBeNull();
  });

  it("matches where the game actually moves the player", () => {
    const { game, input } = testGame();
    const command = { type: "walk", target: tile(40, 30) } as const;
    const { landings } = previewMovement(game, game.defender, [command]);
    input.push(command);
    const actual = landings.map(() => {
      game.tick();
      return game.defender.position;
    });
    expect(actual).toEqual(landings);
  });
});
