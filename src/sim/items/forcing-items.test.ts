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

  it("lose at most one queued second to breaks during a stall", () => {
    const schedule = new WaveSchedule();
    schedule.readForcingItem("scrawled-note");
    schedule.readForcingItem("stone-tablet");
    // the stall closes the tablet, which queues its second behind the note's
    schedule.stall(1, 5);
    schedule.closeInterface();
    schedule.breakInterface(2);
    schedule.breakInterface(3);
    expect(schedule.interfaces.queued).toEqual([{ kind: "second", item: "stone-tablet" }]);
    schedule.breakInterface(6);
    expect(schedule.interfaces.queued).toEqual([{ kind: "second", item: "stone-tablet" }]);
  });

  it("leave one up after a note, the tablet and a locator orb, whatever else breaks them that tick", () => {
    const schedule = new WaveSchedule();
    for (let tick = 1; tick <= 3; tick++) {
      schedule.closeInterface();
      schedule.readForcingItem("scrawled-note");
      schedule.readForcingItem("stone-tablet");
      schedule.closeInterface();
      schedule.feelOrb();
      schedule.breakInterface(tick);
      schedule.advance(tick);
      schedule.breakInterface(tick);
      expect(schedule.interfaces.up).toBe(1);
    }
    schedule.breakInterface(4);
    expect(schedule.interfaces.holding).toBe(false);
  });

  it("lose once to all of a tick's breaks", () => {
    const schedule = new WaveSchedule();
    schedule.readForcingItem("scrawled-note");
    schedule.readForcingItem("stone-tablet");
    schedule.breakInterface(1);
    schedule.breakInterface(1);
    expect(schedule.interfaces.queued).toEqual([{ kind: "second", item: "stone-tablet" }]);
  });

  it("lose even guaranteed seconds to a ranged hit during a stall, but not prayers clicked after the shot", () => {
    const schedule = new WaveSchedule();
    schedule.readForcingItem("scrawled-note");
    schedule.readForcingItem("stone-tablet");
    schedule.stall(1, 5);
    schedule.closeInterface();
    schedule.clickPrayer(true, 3);
    schedule.landShot(4, 2);
    expect(schedule.interfaces.queued.map(({ kind }) => kind)).toEqual(["prayer"]);
    schedule.landShot(5, 3);
    expect(schedule.interfaces.holding).toBe(false);
  });

  it("stay closed while a shot is on its way, and lose only the open one as it lands", () => {
    const schedule = new WaveSchedule();
    const read = () => {
      schedule.readForcingItem("scrawled-note");
      schedule.readForcingItem("stone-tablet");
    };
    read();
    schedule.clearForShot(1);
    expect(schedule.interfaces.holding).toBe(false);
    read();
    schedule.landShot(2, 1);
    expect(schedule.interfaces.open).toBeNull();
    expect(schedule.interfaces.queued.map(({ item }) => item)).toEqual(["scrawled-note", "stone-tablet"]);
  });

  it("break on a call change", () => {
    const schedule = new WaveSchedule();
    advanceTo(schedule, 1, FIRST_CALL_CHANGE - 1);
    schedule.readForcingItem("scrawled-note");
    expect(schedule.advance(FIRST_CALL_CHANGE).callChange).toBe(true);
    expect(schedule.interfaces.holding).toBe(false);
  });

  it("clear their queued seconds on a call change no stall holds", () => {
    const schedule = new WaveSchedule();
    advanceTo(schedule, 1, FIRST_CALL_CHANGE - 1);
    schedule.readForcingItem("scrawled-note");
    schedule.closeInterface();
    expect(schedule.interfaces.queued).toEqual([{ kind: "second", item: "scrawled-note" }]);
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
