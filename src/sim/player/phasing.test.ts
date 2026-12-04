import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { penanceStep } from "../penance/penance-step";
import type { Player } from "./player";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";

const STANDING = tile(30, 40);

// the defender stands still on a tile, with a teammate who acts first or last in the tick
function team(teammateFirst: boolean, teammateAt: Tile) {
  const { game } = testGame({ pidOrder: teammateFirst ? "scroller-first" : "scroller-last" });
  const defender = game.defender;
  defender.position = STANDING;
  const teammate = game.addPlayer(teammateAt, "healer", new InputQueue(), { scroller: true });
  return { game, defender, teammate };
}

function walk(player: Player, to: Tile, running = false): void {
  player.running = running;
  player.follow([to]);
}

// whether a runner north of the tile steps onto it
function letsPenanceThrough(game: ReturnType<typeof testGame>["game"], at: Tile): boolean {
  const north = tile(at.x, at.y + 1);
  const step = penanceStep(game, north, tile(at.x, at.y - 5));
  return step.x === at.x && step.y === at.y;
}

describe("phasing", () => {
  it("leaves a standing player solid", () => {
    const { game } = team(true, tile(25, 40));
    game.tick();
    expect(letsPenanceThrough(game, STANDING)).toBe(false);
  });

  it("phases a standing player another player runs through", () => {
    const { game, defender, teammate } = team(true, tile(29, 40));
    walk(teammate, tile(31, 40), true);
    game.tick();
    expect(defender.phased).toBe(true);
    expect(letsPenanceThrough(game, STANDING)).toBe(true);
  });

  it("phases a player when another player steps off their shared tile", () => {
    const { game, defender, teammate } = team(true, STANDING);
    walk(teammate, tile(31, 40));
    game.tick();
    expect(defender.phased).toBe(true);
  });

  it("ends when the phased player steps", () => {
    const { game, defender, teammate } = team(true, STANDING);
    walk(teammate, tile(31, 40));
    game.tick();
    walk(defender, tile(29, 40));
    game.tick();
    expect(defender.phased).toBe(false);
    expect(letsPenanceThrough(game, tile(29, 40))).toBe(false);
  });

  it("blocks penance while another player stands on a phased player's tile", () => {
    const { game, defender, teammate } = team(true, STANDING);
    walk(teammate, tile(31, 40));
    game.tick();
    walk(teammate, STANDING);
    game.tick();
    expect(defender.phased).toBe(true);
    expect(letsPenanceThrough(game, STANDING)).toBe(false);
  });

  it("phases a player who steps onto a tile another player leaves later in the tick", () => {
    const { game, defender, teammate } = team(false, tile(29, 40));
    defender.position = tile(31, 40);
    walk(defender, STANDING);
    teammate.running = true;
    teammate.follow([tile(30, 40), tile(30, 41)]);
    game.tick();
    expect(defender.position).toEqual(STANDING);
    expect(defender.phased).toBe(true);
  });

  it("leaves a player solid who steps onto a tile another player left earlier in the tick", () => {
    const { game, defender, teammate } = team(true, STANDING);
    defender.position = tile(31, 40);
    walk(teammate, tile(29, 40));
    walk(defender, STANDING);
    game.tick();
    expect([defender.position, teammate.position]).toEqual([STANDING, tile(29, 40)]);
    expect(defender.phased).toBe(false);
  });
});
