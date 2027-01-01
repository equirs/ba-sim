import { describe, expect, it } from "vitest";
import { defaultLoadout } from "../player/attacker-loadout";
import { InputQueue } from "../controller";
import type { Command } from "../commands/commands";
import type { ForcingItem } from "./items";
import { FIRST_CALL_CHANGE, WaveSchedule, waveTick } from "../wave/schedule";
import { testGame } from "../test-game";
import { pushStall } from "../../scripting/api/test-stalls";
import { tile } from "../tile";

// the first spawn check is due on tick 10
const CHECK = 10;
const SPAWN_INTERVAL = 10;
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

  it("keep the tablet's second through any number of events during a stall", () => {
    const schedule = new WaveSchedule();
    schedule.readForcingItem("scrawled-note");
    schedule.readForcingItem("stone-tablet");
    schedule.stall(1, 5);
    schedule.closeInterface();
    [2, 3, 6].forEach((tick) => schedule.interfaces.queueBreak("hit", tick));
    advanceTo(schedule, 1, 6);
    expect(schedule.interfaces.open).toEqual({ kind: "second", item: "stone-tablet" });
    expect(schedule.interfaces.up).toBe(1);
  });

  it("all close from 30.0 for the call change, which lets that check run", () => {
    const schedule = new WaveSchedule();
    advanceTo(schedule, 1, FIRST_CALL_CHANGE - 2);
    schedule.readForcingItem("scrawled-note");
    schedule.readForcingItem("stone-tablet");
    expect(schedule.advance(FIRST_CALL_CHANGE - 1)).toEqual({ spawn: true, callChange: false });
    expect(schedule.interfaces.holding).toBe(false);
  });

  it("lose the first of the two seconds to a call change held by a stall, so a lone note's doesn't last", () => {
    const upAfterStall = (...items: ForcingItem[]) => {
      const schedule = new WaveSchedule();
      const readOn = FIRST_CALL_CHANGE - 5;
      advanceTo(schedule, 1, readOn - 1);
      items.forEach((item) => schedule.readForcingItem(item));
      schedule.stall(readOn, 5);
      schedule.closeInterface();
      advanceTo(schedule, readOn, FIRST_CALL_CHANGE);
      return schedule.interfaces.up;
    };
    expect(upAfterStall("scrawled-note", "stone-tablet")).toBe(1);
    expect(upAfterStall("scrawled-note")).toBe(0);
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

  it("holds the check with the note's second while a walk clicked after the note moves the player each tick", () => {
    const { game, input, player, read } = main("stone-tablet");
    for (let i = 0; i < 3; i++) {
      const from = player.position;
      input.push(read("scrawled-note"));
      input.push({ type: "walk", target: tile(34, 46) });
      game.tick();
      expect(player.position).not.toEqual(from);
      expect(game.schedule.interfaces.open).toEqual({ kind: "second", item: "scrawled-note" });
      expect(game.schedule.interfaces.queued).toEqual([]);
    }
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

  it("feels the locator orb once a tick", () => {
    const { game, input, player } = main("stone-tablet");
    const feel = { type: "feel", slot: player.inventory.slots.indexOf("locator-orb") } as const;
    input.push(feel);
    input.push(feel);
    game.tick();
    expect(player.health.hits).toHaveLength(1);
    input.push(feel);
    game.tick();
    expect(player.health.hits).toHaveLength(2);
  });

  it("hold a check past a stall only when read before it", () => {
    // a Herblore cape clicked at 18.0 holds the 24.0 check through 26.4
    const checkAfterCape = (readAt: number) => {
      const { game, input, player, read } = main("stone-tablet");
      while (game.ticks < waveTick(26.4)) {
        if (game.ticks === waveTick(readAt)) {
          input.push(read("scrawled-note"));
          input.push(read("stone-tablet"));
        }
        if (game.ticks === waveTick(18.0)) {
          pushStall(input, player, "herblore-cape");
        }
        game.tick();
      }
      game.tick();
      return game.schedule.interfaces.holding ? null : game.schedule.nextSpawnCheck - SPAWN_INTERVAL;
    };
    expect(checkAfterCape(18.0)).toBeNull();
    expect(checkAfterCape(25.8)).toBe(waveTick(27.0));
    expect(checkAfterCape(26.4)).toBe(waveTick(27.0));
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
