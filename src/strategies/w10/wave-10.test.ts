import { describe, expect, it } from "vitest";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { preset } from "../catalog";
import { play, sweep } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
import tordontDoubleTen from "./w10-x-69s-def";
import tordontRegTen from "./w10-reg-def";

const options = { wave: 10, scripts: { defender: scriptOf(tordontRegTen) }, depth: 1 };

describe("W10 Reg", () => {
  const results = sweep(options);

  it("kills every runner at 63.0 whatever their first movements", () => {
    const ends = new Set(results.map((result) => result.allDeadTick));
    expect([...ends].map((tick) => tick && waveSeconds(tick))).toEqual([63]);
  });

  it.each([
    [["ss", "s", "s", "w", "w", "w"], 35],
    [["se", "w", "w", "s", "s", "s"], 39],
    [["ss", "s", "s", "s", "s", "e"], 35],
  ])("kills the runners on the logged ticks for movements %j", (movements, firstDeath) => {
    expect(play(options, movements).deathTicks).toEqual([firstDeath, 105, 105, 105, 105, 105]);
  });

  it("lets a first runner that goes west twice pass unbumped", () => {
    expect(play(options, ["ww", "ss", "ss", "ss", "ss", "es"]).deathTicks).toEqual([45, 105, 105, 105, 105, 105]);
  });

  it("hides from the 12s healer, drops the 4th food before runner 2 heads for the trap food, and lures the 60s healer", () => {
    expect(results.flatMap((result) => result.notes)).toEqual([]);
  });
});

describe("W10 Reg preset", () => {
  it.each([
    [203, "ew w w w s s"],
    [55, "ww s s s s s"],
  ])("has the healer keep out of runner 1's way on seed %i, so the multi isn't broken", (seed, moves) => {
    const team = { ...presetWave(preset("Reg", 10)), depth: 1, attackersPotted: true, seed };
    const { deathTicks } = play({ ...team, maxTicks: waveTick(66.0) }, moves.split(" "));
    expect(deathTicks.slice(1)).toEqual([105, 105, 105, 105, 105]);
  });

  it.each([1, 2, 3, 4, 5, 6])("has the main call its stall's end, or a tick later, on seed %i", (seed) => {
    const team = { ...presetWave(preset("Reg", 10)), depth: 1, attackersPotted: true, seed };
    let late: number | null = null;
    play({ ...team, maxTicks: waveTick(84.0) }, [], ({ messages, participants, schedule, ticks }) => {
      const main = participants.find(({ scroller }) => scroller)!.player;
      const call = messages.find(({ from, text }) => from === main && /^\d+(\.\d)?$/.test(text));
      if (call !== undefined && schedule.isStalled(ticks)) {
        late ??= waveTick(Number(call.text)) - schedule.stallEndsOn;
      }
    });
    expect([0, 1]).toContain(late);
  });
});

describe("W10 X", () => {
  const dblOptions = { wave: 10, scripts: { defender: scriptOf(tordontDoubleTen) }, depth: 1 };
  const results = sweep(dblOptions);

  it("kills four runners together on the food south-east of the trap whatever their first movements", () => {
    expect(results.every((result) => result.deathTicks.filter((tick) => tick === 85).length === 4)).toBe(true);
  });

  it("feeds the runner left out of the stack on the food north-west of the trap", () => {
    expect(play(dblOptions, ["ss", "s", "s", "s", "s", "s"]).deathTicks).toEqual([35, 85, 85, 85, 85, 87]);
  });

  it("hides from the 12s, 42s and 48s healers and lures the 54s healer", () => {
    expect(results.flatMap((result) => result.notes)).toEqual([]);
  });
});

describe("W10 X 69s preset", () => {
  const options = { ...presetWave(preset("X 69s", 10)), depth: 1, attackersPotted: true };

  it("ends on 69.0 on the recorded seed", () => {
    const { waveEndTick } = play({ ...options, seed: 1796674515302 }, "ws s s s w w".split(" "));
    expect(waveEndTick).toBe(waveTick(69.0));
  });

  it("has the main cape on 60.0 when the last reserve spawns then", () => {
    const { notes, waveEndTick } = play({ ...options, seed: 43 }, []);
    expect(notes.map(({ label }) => label)).toContain("caped at 60.0 for a 60 spawn");
    expect(waveEndTick).toBe(waveTick(76.2));
  });

  it("has the main cape cooking for the healer player's 72+ after a late restock", () => {
    let called = false;
    let stall: string | null = null;
    const { waveEndTick } = play({ ...options, seed: 20 }, [], (game) => {
      called ||= game.messages.some(({ text }) => text === "72+");
      stall = game.scrollerStall;
    });
    expect(called).toBe(true);
    expect(stall).toBe("cooking-cape");
    expect(waveEndTick).toBe(waveTick(72.0));
  });
});

describe("W10 X 66s preset", () => {
  const options = { ...presetWave(preset("X 66s", 10)), depth: 1, attackersPotted: true };

  it("ends on 66.0 on the recorded seed", () => {
    const { waveEndTick } = play({ ...options, seed: 1796849384493 }, "s e s e e e".split(" "));
    expect(waveEndTick).toBe(waveTick(66.0));
  });
});
