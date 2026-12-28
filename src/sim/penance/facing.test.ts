import { describe, expect, it } from "vitest";
import { tile, type Tile } from "../tile";
import { turn } from "./facing";
import { firstHealer, hiddenDefender } from "./healers/healer-test-game";

const npc = (position: Tile, previousPosition = position) => ({ position, previousPosition, facing: 180 });

describe("turn", () => {
  it("faces the target, wherever the npc stepped", () => {
    const fighter = npc(tile(30, 30), tile(29, 30));
    turn(fighter, tile(30, 35));
    expect(fighter.facing).toBe(0);
  });

  it("faces the way it stepped without a target", () => {
    const fighter = npc(tile(30, 30), tile(31, 29));
    turn(fighter, null);
    expect(fighter.facing).toBe(315);
  });

  it("keeps its facing while it stands without a target, or on its target's tile", () => {
    const fighter = npc(tile(30, 30));
    turn(fighter, null);
    turn(fighter, tile(30, 30));
    expect(fighter.facing).toBe(180);
  });
});

describe("a healer with a target", () => {
  it("turns as the player moves", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    healer.position = tile(41, 39);
    healer.target = { kind: "player", player: game.defender };
    game.defender.position = tile(46, 39);
    game.tick();
    const before = healer.facing;
    game.defender.position = tile(46, 34);
    game.tick();
    expect(before).toBe(90);
    expect(healer.facing).toBeGreaterThan(110);
  });
});
