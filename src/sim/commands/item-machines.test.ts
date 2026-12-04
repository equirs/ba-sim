import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { operateMachine } from "./item-machines";
import { testGame } from "../test-game";
import { tile } from "../tile";

describe("item machines", () => {
  it("turn their arm on the tick a player stocks, but not for another role", () => {
    const { game } = testGame();
    const healer = game.addPlayer(tile(30, 40), "healer", new InputQueue());
    game.tick();
    operateMachine(game, healer, { kind: "dispenser" });
    expect(game.machineUsedOn.dispenser).toBeUndefined();
    operateMachine(game, game.defender, { kind: "dispenser" });
    expect(game.machineUsedOn.dispenser).toBe(game.ticks);
    expect(game.machineUsedOn["healer-dispenser"]).toBeUndefined();
  });
});
