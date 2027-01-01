import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Command } from "../commands/commands";
import { rockDialogOf } from "./pet-rock";
import { testGame } from "../test-game";
import { tile } from "../tile";

function rockHolder(scroller = true) {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false });
  const input = new InputQueue();
  const player = game.addPlayer(tile(24, 46), "attacker", input, { scroller });
  player.inventory.put(27, "pet-rock");
  const click = (...commands: Command[]) => {
    commands.forEach((command) => input.push(command));
    game.tick();
  };
  const interact: Command = { type: "pet-rock", slot: 27 };
  return { game, player, click, interact };
}

describe("pet rock", () => {
  it("opens its options menu, which holds the scroller's spawn checks until something closes it", () => {
    const { game, player, click, interact } = rockHolder();
    click(interact);
    expect(rockDialogOf(game, player)).toBe("options");
    expect(game.schedule.interfaces.holding).toBe(true);
    click({ type: "walk", target: tile(26, 46) });
    expect(rockDialogOf(game, player)).toBeNull();
    expect(game.schedule.interfaces.holding).toBe(false);
  });

  it("strokes for 5 ticks from the option's click, which the menu takes from the tick after it opens", () => {
    const { game, player, click, interact } = rockHolder();
    click(interact, { type: "rock-option", option: "stroke" });
    expect(rockDialogOf(game, player)).toBe("options");
    click({ type: "rock-option", option: "stroke" });
    expect(game.schedule.stallEndsOn - game.ticks).toBe(5);
    const start = game.ticks;
    expect(player.appearance.animation).toEqual({ kind: "stroke", tick: start });
    expect(rockDialogOf(game, player)).toBeNull();
    expect(game.messages.at(-1)).toMatchObject({ text: "You stroke your pet rock.", tick: start });
    while (game.ticks < start + 5) {
      game.tick();
    }
    expect(game.messages.at(-1)).toMatchObject({ text: "Your rock seems much happier.", tick: start + 5 });
  });

  it("closes its menu without a stroke for 8 ticks after a combat hit", () => {
    const { game, player, click, interact } = rockHolder();
    player.health.queue({ amount: 0, landsOn: game.ticks + 1, style: "damage", combat: true });
    game.tick();
    const messages = game.messages.length;
    click(interact);
    click({ type: "rock-option", option: "stroke" });
    expect(rockDialogOf(game, player)).toBeNull();
    expect(player.activity).toBeNull();
    expect(game.messages).toHaveLength(messages);
  });

  it("shows Fetch's line, then stalls 18 ticks once it's continued", () => {
    const { game, player, click, interact } = rockHolder();
    click(interact);
    click({ type: "rock-option", option: "fetch" });
    expect(rockDialogOf(game, player)).toBe("fetch");
    expect(game.schedule.isStalled(game.ticks)).toBe(false);
    click({ type: "continue" });
    expect(game.schedule.stallEndsOn - game.ticks).toBe(18);
    expect(player.appearance.animation?.kind).toBe("fetch");
  });

  it("starts no stall once a strong event breaks Stay's line", () => {
    const { game, click, interact } = rockHolder();
    click(interact);
    click({ type: "rock-option", option: "stay" });
    game.schedule.interfaces.queueBreak("hit", game.ticks);
    game.tick();
    click({ type: "continue" });
    expect(game.schedule.isStalled(game.ticks)).toBe(false);
  });

  it("posts a message for Talk and Feed, which close the menu without a stall", () => {
    const { game, player, click, interact } = rockHolder();
    click(interact);
    click({ type: "rock-option", option: "feed" });
    expect(game.messages.filter(({ to }) => to === player).map(({ text }) => text)).toEqual([
      "You try and feed the rock.",
      "Your rock doesn't seem hungry.",
    ]);
    expect(rockDialogOf(game, player)).toBeNull();
    expect(game.schedule.isStalled(game.ticks)).toBe(false);
  });

  it("opens a teammate's menu without holding the wave, and closes it on other clicks", () => {
    const { game, player, click, interact } = rockHolder(false);
    click(interact);
    expect(rockDialogOf(game, player)).toBe("options");
    expect(game.schedule.interfaces.holding).toBe(false);
    click({ type: "walk", target: tile(26, 46) });
    expect(rockDialogOf(game, player)).toBeNull();
  });
});
