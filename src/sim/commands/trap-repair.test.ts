import { describe, expect, it } from "vitest";
import { EAST_TRAP } from "../arena-layout";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";

describe("trap repair", () => {
  function brokenTrapGame() {
    const setup = testGame();
    setup.game.traps.east.charges = 0;
    setup.game.defender.position = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
    setup.game.defender.inventory.add("logs");
    return setup;
  }

  // as in a POV: a walk landing next to the trap at 44.4 and a repair clicked then starts at 45.6, done at 48.0
  it("starts a repair clicked right after arriving a tick late", () => {
    const { game, input } = brokenTrapGame();
    game.defender.position = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 1);
    input.push({ type: "walk", target: tile(EAST_TRAP.x + 1, EAST_TRAP.y) });
    game.tick();
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.activity).toBeNull();
    game.tick();
    expect(game.defender.activity).toEqual({ kind: "repair", trap: game.traps.east, finishesOn: 7 });
  });

  it("starts a repair clicked from a tile away 2 ticks after arriving", () => {
    const { game, input } = brokenTrapGame();
    game.defender.position = tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1);
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.position).not.toEqual(tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1));
    game.tick();
    expect(game.defender.activity).toBeNull();
    game.tick();
    expect(game.defender.activity).not.toBeNull();
  });

  it("refuses a repair by any role but the defender", () => {
    const { game } = brokenTrapGame();
    for (const role of ["attacker", "collector", "healer"] as const) {
      const input = new InputQueue();
      const player = game.addPlayer(tile(EAST_TRAP.x + 1, EAST_TRAP.y), role, input);
      // makes room in an attacker's full inventory
      player.inventory.takeFrom(26);
      player.inventory.takeFrom(27);
      player.inventory.add("logs");
      player.inventory.add("hammer");
      input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
      game.tick();
      game.tick();
      expect(player.inventory.count("logs"), role).toBe(1);
      expect(player.activity, role).toBeNull();
      expect(game.messages.filter(({ to }) => to === player).at(-1)?.text).toContain("must be the defender");
    }
  });

  // walk clicks spammed during a repair
  it("charges the trap 4 ticks after starting and frees the player the tick after", () => {
    const { game, input } = brokenTrapGame();
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.activity).toEqual({ kind: "repair", trap: game.traps.east, finishesOn: 5 });
    expect(game.defender.appearance.animation).toEqual({ kind: "repair", tick: 1 });
    game.tick();
    game.tick();
    input.push({ type: "walk", target: tile(45, 40) });
    game.tick();
    expect(game.traps.east.charges).toBe(0);
    input.push({ type: "walk", target: tile(45, 40) });
    game.tick();
    expect(game.traps.east.charges).toBe(2);
    expect(game.defender.inventory.count("logs")).toBe(0);
    expect(game.defender.position).toEqual(tile(45, 35));
    input.push({ type: "walk", target: tile(45, 40) });
    game.tick();
    expect(game.defender.position).toEqual(tile(45, 37));
  });

  it("needs logs", () => {
    const { game, input } = brokenTrapGame();
    game.defender.inventory.remove("logs");
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.activity).toBeNull();
    expect(game.messages.at(-1)?.text).toBe("You need some ordinary logs to fix the traps.");
  });

  it("needs a hammer when none is equipped", () => {
    const { game, input } = testGame({ hammerEquipped: false });
    game.traps.east.charges = 1;
    game.defender.position = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
    game.defender.inventory.add("logs");
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.messages.at(-1)?.text).toBe("You need a hammer to fix the trap.");
  });
});
