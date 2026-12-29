import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";
import type { Command } from "./commands";

const PRAYER: Command = { type: "prayer", prayer: "Smite" };
const LOGS = tile(30, 30);
const WALK_TICKS = 6;

// a player who clicks logs a few tiles away, then plays a tick for each list of clicks
function pickup(scroller: boolean) {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false });
  const input = new InputQueue();
  const player = game.addPlayer(tile(30, 26), "defender", input, { scroller });
  game.ground.add({ kind: "logs", tile: LOGS, good: false });
  const play = (...commands: Command[]) => {
    commands.forEach((command) => input.push(command));
    game.tick();
  };
  const before = player.inventory.count("logs");
  play({ type: "interact", target: { kind: "ground-item", tile: LOGS, item: "logs" } });
  return { player, play, taken: () => player.inventory.count("logs") - before };
}

describe("an action behind an open interface", () => {
  it.each([true, false])("waits at its target until the interface closes (scroller: %s)", (scroller) => {
    const { player, play, taken } = pickup(scroller);
    play(PRAYER);
    for (let i = 0; i < WALK_TICKS; i++) {
      play();
    }
    expect(player.position).toEqual(LOGS);
    expect(taken()).toBe(0);
    play({ type: "close-interface" });
    expect(taken()).toBe(1);
  });

  it("is replaced by a walk that closes the interface", () => {
    const { player, play, taken } = pickup(false);
    play(PRAYER);
    for (let i = 0; i < WALK_TICKS; i++) {
      play();
    }
    play({ type: "walk", target: tile(30, 26) });
    play();
    expect(taken()).toBe(0);
    expect(player.position).not.toEqual(LOGS);
  });
});
