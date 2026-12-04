import { describe, expect, it } from "vitest";
import { startRepair } from "../items/defender-actions";
import { testGame } from "../test-game";

describe("starting a repair", () => {
  const withLogs = () => {
    const { game } = testGame();
    game.defender.inventory.add("logs");
    return { game, trap: game.traps.east, player: game.defender };
  };

  it("refuses a full trap", () => {
    const { game, trap, player } = withLogs();
    startRepair(game, player, trap);
    expect(player.activity).toBeNull();
    expect(game.messages.at(-1)!.text).toBe("The trap doesn't need fixing.");
    expect(player.inventory.count("logs")).toBe(1);
  });

  it("refuses a trap that was full on the tick before", () => {
    const { game, trap, player } = withLogs();
    game.ticks = 10;
    trap.spendCharge(game.ticks);
    startRepair(game, player, trap);
    expect(player.activity).toBeNull();
  });

  it("starts on the tick after the trap left full", () => {
    const { game, trap, player } = withLogs();
    game.ticks = 10;
    trap.spendCharge(game.ticks);
    game.ticks = 11;
    startRepair(game, player, trap);
    expect(player.activity).not.toBeNull();
  });

  it("starts on the tick a trap drops from 1 charge to 0", () => {
    const { game, trap, player } = withLogs();
    game.ticks = 10;
    trap.spendCharge(game.ticks);
    game.ticks = 20;
    trap.spendCharge(game.ticks);
    startRepair(game, player, trap);
    expect(player.activity).not.toBeNull();
  });
});
