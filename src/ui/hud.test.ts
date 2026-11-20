import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { callText, healerSummary, nextCheckText, stallEndText, stallText } from "./hud";

describe("side panel info", () => {
  const seated = (role: "healer" | "attacker" | "collector") => {
    const { game } = testGame();
    return { game, player: game.addPlayer(tile(30, 40), role, new InputQueue()) };
  };

  it("shows each role what its partner told it by horn, and a dash before then", () => {
    const { game } = testGame();
    const input = new InputQueue();
    game.addPlayer(tile(30, 40), "healer", input);
    expect(callText(game, game.defender)).toBe("–");
    input.push({ type: "tell", call: "worms" });
    game.tick();
    expect(callText(game, game.defender)).toBe("Worms");
  });

  it("shows a collector the egg color the attacker told", () => {
    const { game, player } = seated("collector");
    const input = new InputQueue();
    game.addPlayer(tile(30, 41), "attacker", input);
    input.push({ type: "tell", call: "blue-egg" });
    game.tick();
    expect(callText(game, player)).toBe("Blue egg");
  });

  it("shows no item for an attacker, who hears a style", () => {
    const { game, player } = seated("attacker");
    expect(callText(game, player)).toBe("–");
  });

  it("shows the scroller's stall until it ends", () => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    const input = new InputQueue();
    game.addPlayer(tile(30, 40), "attacker", input, { scroller: true });
    expect(stallText(game)).toBe("–");
    input.push({ type: "stall", stall: "slayer-cape" });
    game.tick();
    const endsOn = game.ticks + 5;
    expect(stallText(game)).toBe(`Slayer cape, ends ${(endsOn * 0.6).toFixed(1)}s`);
    expect(stallEndText(game)).toBe(`${(endsOn * 0.6).toFixed(1)}s`);
    while (game.ticks < endsOn) {
      game.tick();
    }
    expect(stallText(game)).toBe("–");
    expect(stallEndText(game)).toBeNull();
  });

  it("shows the next spawn check, pushed back by the scroller's stall", () => {
    const { game } = testGame({ spawnHealers: false });
    const input = new InputQueue();
    game.addPlayer(tile(30, 40), "attacker", input, { scroller: true });
    expect(nextCheckText(game)).toBe("6.0s");
    while (game.ticks < 9) {
      game.tick();
    }
    input.push({ type: "stall", stall: "shrink" });
    game.tick();
    expect(nextCheckText(game)).toBe("7.8s");
    while (game.ticks < 13) {
      game.tick();
    }
    expect(nextCheckText(game)).toBe("13.8s");
  });

  it("counts healers, then shows when the last died", () => {
    const { game } = testGame();
    const { total } = game.healers.counts;
    expect(healerSummary(game)).toBe(`0 / ${total} killed`);
    game.healers.killed = 1;
    expect(healerSummary(game)).toBe(`1 / ${total} killed`);
    game.healers.allDeadTick = 50;
    expect(healerSummary(game)).toBe("all dead at 30.0s");
  });

  it("shows healers as off when they don't spawn", () => {
    const { game } = testGame({ spawnHealers: false });
    expect(healerSummary(game)).toBe("off");
  });
});
