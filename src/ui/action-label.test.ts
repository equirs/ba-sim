import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { actionLabel } from "./action-label";

describe("action label", () => {
  function setup() {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    const player = game.addPlayer(tile(30, 40), "defender", new InputQueue());
    return { game, player };
  }

  it("names the player's activity", () => {
    const { game, player } = setup();
    expect(actionLabel(game, player)).toBe("–");
    player.activity = { kind: "repair", trap: game.traps.east, finishesOn: 10 };
    expect(actionLabel(game, player)).toBe("Repairing East trap");
    player.activity = { kind: "shoot", color: "red", at: "healer", finishesOn: 10 };
    expect(actionLabel(game, player)).toBe("Shoot red → healer");
  });

  it("names the interaction the player walks to", () => {
    const { game, player } = setup();
    player.interaction = { kind: "dispenser" };
    expect(actionLabel(game, player)).toBe("Stock-Up");
    player.interaction = { kind: "dispenser", take: "tofu" };
    expect(actionLabel(game, player)).toBe("Take tofu");
    player.interaction = { kind: "attack", npc: "fighter", id: 1 };
    expect(actionLabel(game, player)).toBe("Attack fighter");
  });
});
