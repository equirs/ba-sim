import { describe, expect, it } from "vitest";
import { defaultLoadout } from "./attacker-loadout";
import { InputQueue } from "./controller";
import type { Command } from "./commands";
import type { ForcingItem } from "./items";
import { FIRST_CALL_CHANGE, WaveSchedule } from "./schedule";
import { testGame } from "./test-game";
import { tile } from "./tile";

// the first spawn check is due on tick 10
const CHECK = 10;
const MAIN_START = tile(24, 46);

function advanceTo(schedule: WaveSchedule, from: number, to: number): boolean[] {
  return Array.from({ length: to - from + 1 }, (_, i) => schedule.advance(from + i).spawn);
}

describe("forcing items on the wave schedule", () => {
  it("hold the spawn check until the scroller closes the note and its second", () => {
    const schedule = new WaveSchedule();
    advanceTo(schedule, 1, CHECK - 1);
    schedule.readForcingItem("scrawled-note");
    expect(advanceTo(schedule, CHECK, CHECK + 4)).toEqual([false, false, false, false, false]);
    schedule.closeInterface();
    expect(schedule.advance(CHECK + 5).spawn).toBe(false);
    schedule.closeInterface();
    expect(schedule.advance(CHECK + 6).spawn).toBe(true);
  });

  it("break on a call change", () => {
    const schedule = new WaveSchedule();
    advanceTo(schedule, 1, FIRST_CALL_CHANGE - 1);
    schedule.readForcingItem("scrawled-note");
    expect(schedule.advance(FIRST_CALL_CHANGE).callChange).toBe(true);
    expect(schedule.interfaces.holding).toBe(false);
  });
});

describe("forcing kit", () => {
  function main(item: ForcingItem) {
    const loadout = defaultLoadout("main");
    const inventory = loadout.inventory.map((slot) =>
      item === "translated-note" && slot === "stone-tablet" ? "translated-note" : slot,
    );
    const { game } = testGame({ attackerLoadouts: { main: { ...loadout, inventory } } });
    const input = new InputQueue();
    const player = game.addPlayer(MAIN_START, "attacker", input, { scroller: true });
    const read = (kind: ForcingItem): Command => ({ type: "read", slot: player.inventory.slots.indexOf(kind) });
    return { game, input, player, read };
  }

  it("goes in the scroller's inventory", () => {
    expect(main("stone-tablet").player.inventory.slots).toEqual(
      expect.arrayContaining(["scrawled-note", "stone-tablet", "locator-orb"]),
    );
    expect(main("translated-note").player.inventory.slots).toEqual(
      expect.arrayContaining(["scrawled-note", "translated-note", "locator-orb"]),
    );
  });

  it("stops the player on reading the tablet, but not the notes", () => {
    const moved = (item: ForcingItem) => {
      const { game, input, player, read } = main(item);
      input.push({ type: "walk", target: tile(34, 46) });
      game.tick();
      input.push(read(item));
      game.tick();
      const at = player.position;
      game.tick();
      return at.x !== player.position.x;
    };
    expect(moved("stone-tablet")).toBe(false);
    expect(moved("scrawled-note")).toBe(true);
  });

  it("feels the locator orb for a 0 splat, which leaves only the tablet's second up", () => {
    const { game, input, player, read } = main("stone-tablet");
    input.push(read("scrawled-note"));
    input.push(read("stone-tablet"));
    input.push({ type: "feel", slot: player.inventory.slots.indexOf("locator-orb") });
    game.tick();
    expect(player.health.hits.map(({ amount }) => amount)).toEqual([0]);
    expect(game.schedule.interfaces.open).toEqual({ kind: "second", item: "stone-tablet" });
    expect(game.schedule.interfaces.queued).toEqual([]);
  });

  it("closes the tablet with an equip clicked after the reads, but not before them", () => {
    const openAfter = (order: "reads-first" | "equip-first") => {
      const { game, input, player, read } = main("stone-tablet");
      const equip: Command = { type: "wield", slot: player.inventory.slots.indexOf("dragon-claws") };
      const reads = [read("scrawled-note"), read("stone-tablet")];
      (order === "reads-first" ? [...reads, equip] : [equip, ...reads]).forEach((command) => input.push(command));
      game.tick();
      return game.schedule.interfaces.open;
    };
    expect(openAfter("reads-first")).toEqual({ kind: "second", item: "scrawled-note" });
    expect(openAfter("equip-first")).toEqual({ kind: "first", item: "stone-tablet" });
  });
});
