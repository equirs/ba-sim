import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import { damageBy } from "../penance/hits";
import { testGame } from "../test-game";
import { tickHealer } from "../penance/healers/healer-ai";
import { tile } from "../tile";
import { recordHits } from "./wave-log";

const linesOn = (game: Game, tick: number) =>
  game.log.entries.filter((entry) => entry.tick === tick).map(({ who, text }) => `${who} ${text}`);

const runTo = (game: Game, tick: number) => {
  while (game.ticks < tick) {
    game.tick();
  }
};

describe("wave log", () => {
  it("logs a tick's clicks, then the penance, then the players' turns", () => {
    const { game, input } = testGame({ spawnHealers: false });
    runTo(game, 14);
    const { x, y } = game.defender.position;
    input.push({ type: "walk", target: tile(x + 1, y) });
    game.tick();
    const lines = linesOn(game, 15);
    const order = [`Defender clicks walk to (${x + 1}, ${y})`, "6s runner", `Defender walks to (${x + 1}, ${y})`];
    const found = order.map((text) => lines.findIndex((line) => line.startsWith(text)));
    expect(found).not.toContain(-1);
    expect(found).toEqual([...found].sort((a, b) => a - b));
  });

  it("names clicked items before the click takes them out of the inventory", () => {
    const { game, input } = testGame();
    game.defender.inventory.put(3, "logs");
    input.push({ type: "drop", slot: 3 });
    game.tick();
    const { x, y } = game.defender.position;
    expect(linesOn(game, 1)).toEqual(
      expect.arrayContaining(["Defender clicks drop logs", `Defender drops logs at (${x}, ${y})`]),
    );
  });

  it("logs the wave's spawns and calls", () => {
    const { game } = testGame();
    runTo(game, 51);
    expect(linesOn(game, 0).some((line) => line.startsWith("Wave rolls"))).toBe(true);
    const spawns = linesOn(game, 10);
    expect(spawns[0]).toBe("Wave checks for spawns");
    expect(spawns[1]).toMatch(/^6s runner spawns/);
    expect(linesOn(game, 51).some((line) => line.startsWith("Wave rolls"))).toBe(true);
  });

  it("logs each hit once, with who dealt it", () => {
    const { game } = testGame();
    const healerPlayer = game.addPlayer(tile(30, 40), "healer", new InputQueue());
    runTo(game, 10);
    const healer = game.healers.list[0]!;
    healer.takeHit(3, game.ticks, damageBy(healerPlayer));
    recordHits(game, healer);
    recordHits(game, healer);
    const hits = linesOn(game, 10).filter((line) => line.includes("damage"));
    expect(hits).toEqual([`6s healer takes 3 damage from Healer, ${healer.hitpoints} HP left`]);
  });

  it("doesn't take a hit from an egg for regeneration", () => {
    const { game } = testGame();
    runTo(game, 11);
    const healer = game.healers.list[0]!;
    healer.takeHit(3, game.ticks, damageBy(game.defender));
    tickHealer(game, healer);
    const lines = linesOn(game, 11);
    expect(lines.some((line) => line.startsWith("6s healer takes 3"))).toBe(true);
    expect(lines.filter((line) => line.includes("regenerates"))).toEqual([]);
  });

  it("names the NPC a click targets by its spawn time", () => {
    const { game } = testGame();
    const input = new InputQueue();
    game.addPlayer(tile(30, 40), "healer", input);
    runTo(game, 20);
    input.push({ type: "interact", target: { kind: "healer", id: 2, food: "poisoned-tofu" } });
    game.tick();
    expect(linesOn(game, 21)).toContain("Healer clicks Use poisoned tofu → 12s healer");
  });

  it("tells a healer from a penance healer", () => {
    const { game } = testGame();
    game.addPlayer(tile(30, 40), "healer", new InputQueue());
    runTo(game, 60);
    const groupsOf = (who: string) => new Set(game.log.entries.filter((e) => e.who === who).map(({ group }) => group));
    expect(groupsOf("6s healer")).toEqual(new Set(["penance-healer"]));
    expect(groupsOf("Healer")).toEqual(new Set(["healer"]));
  });
});
