import { describe, expect, it } from "vitest";
import { DEFENDER_DISPENSER } from "../arena-layout";
import type { Command } from "./commands";
import { testGame } from "../test-game";
import { tile } from "../tile";

// plays from a click on the dispenser 2 ticks' run away, with the command on the next tick
function stockWith(command: (game: ReturnType<typeof testGame>["game"]) => Command): ReturnType<typeof testGame> {
  const setup = testGame();
  const { game, input } = setup;
  game.defender.position = tile(DEFENDER_DISPENSER.x, DEFENDER_DISPENSER.y + 4);
  game.defender.inventory.add("worms");
  input.push({ type: "interact", target: { kind: "dispenser" } });
  game.tick();
  input.push(command(game));
  for (let i = 0; i < 4; i++) {
    game.tick();
  }
  return setup;
}

describe("inventory clicks on the way to an action", () => {
  it("drop the action but keep the path for a horn call", () => {
    const { game } = stockWith(() => ({ type: "tell", call: "poisoned-tofu" }));
    expect(game.defender.position).toEqual(DEFENDER_DISPENSER);
    expect(game.defender.inventory.count("tofu")).toBe(0);
  });

  it("drop the action but keep the path for a drop read at once", () => {
    const { game } = stockWith((at) => ({ type: "drop", slot: at.defender.inventory.slots.indexOf("worms") }));
    expect(game.defender.position).toEqual(DEFENDER_DISPENSER);
    expect(game.defender.inventory.count("tofu")).toBe(0);
  });

  it("keep the action for chat and combat styles", () => {
    for (const command of [
      { type: "chat", channel: "public", text: "hi" },
      { type: "attack-style", button: 1 },
    ] as const) {
      const { game } = stockWith(() => command);
      expect(game.defender.inventory.count("tofu")).toBeGreaterThan(0);
    }
  });

  it("keep the action for a piece of gear taken off", () => {
    const setup = stockWith((at) => {
      at.defender.equipment.wear("infernal-max-cape");
      return { type: "remove", slot: "cape" };
    });
    expect(setup.game.defender.equipment.get("cape")).toBeNull();
    expect(setup.game.defender.inventory.count("tofu")).toBeGreaterThan(0);
  });

  it("let an action due to land that tick land first", () => {
    const { game, input } = testGame();
    game.defender.inventory.add("worms");
    input.push({ type: "interact", target: { kind: "dispenser" } });
    game.tick();
    game.tick();
    input.push({ type: "drop", slot: game.defender.inventory.slots.indexOf("worms") });
    game.tick();
    expect(game.defender.inventory.count("tofu")).toBe(9);
  });
});
