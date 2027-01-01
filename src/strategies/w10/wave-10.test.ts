import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";
import { playFixed } from "../../scripting/run/play-fixed";
import { play, sweep } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
import { tile } from "../../sim/tile";
import tordontDoubleTen from "./w10-x-69s-def";
import tordontRegTen from "./w10-reg-def";

const options = { wave: 10, scripts: { defender: scriptOf(tordontRegTen) }, depth: 1 };

describe("W10 Reg", () => {
  const results = sweep(options);

  it("lets a first runner that goes west twice pass unbumped", () => {
    expect(play(options, ["ww", "ss", "ss", "ss", "ss", "es"]).deathTicks).toEqual([45, 105, 105, 105, 105, 105]);
  });

  it("hides from the 12s healer, drops the 4th food before runner 2 heads for the trap food, and lures the 60s healer", () => {
    expect(results.flatMap((result) => result.notes)).toEqual([]);
  });
});

describe("W10 Reg preset", () => {
  const REG = preset("Reg", 10);

  // bumping runner 1 breaks the multi
  it.each([
    { runners: "ew", healers: { 2: "h (50,61)" } },
    { runners: "ww", healers: { 1: "h 13.2(27,84) 1 d (20,1)", 2: "h 15.6(-24,65)" } },
  ])("has the healer keep out of runner 1's way on $runners", (fixed) => {
    const { deathTicks } = playFixed(REG, { ...fixed, until: 66.0 });
    expect(deathTicks.slice(1)).toEqual([105, 105, 105, 105, 105]);
  });

  it("has the defender kill the runners that left the stack", () => {
    const { deathTicks, allDeadTick } = playFixed(REG, { until: 180.0 }, ({ ticks, runners }) => {
      if (ticks === waveTick(48.0)) {
        const stack = runners.list.filter(({ id }) => id > 1);
        stack.forEach((runner) => (runner.position = tile(30 + (runner.id % 3), 45)));
      }
    });
    expect(deathTicks.filter((tick) => tick === 105)).toEqual([]);
    expect(allDeadTick).not.toBeNull();
  });

  it.each([
    { name: "its stall's end", healers: { 5: "h 5 m" }, late: 0, end: 79.8 },
    { name: "a tick after its stall, which the interface holds", healers: {}, late: 1, end: 77.4 },
  ])("has the main call $name", ({ healers, late, end }) => {
    let called: number | null = null;
    let stallEnds: number | null = null;
    const { waveEndTick } = playFixed(REG, { healers }, ({ messages, schedule, ticks }, scripted) => {
      const main = scripted.playerOf("main attacker");
      const call = messages.find(({ from, text }) => from === main && /^\d+(\.\d)?$/.test(text));
      if (call !== undefined && schedule.isStalled(ticks)) {
        called ??= waveTick(Number(call.text));
        stallEnds ??= schedule.stallEndsOn;
      }
    });
    expect(called).toBe(waveTick(end));
    expect(stallEnds).toBe(waveTick(end) - late);
    expect(waveEndTick).toBe(waveTick(end));
  });
});

describe("W10 X", () => {
  const dblOptions = { wave: 10, scripts: { defender: scriptOf(tordontDoubleTen) }, depth: 1 };
  const results = sweep(dblOptions);

  it("feeds the runner left out of the stack on the food north-west of the trap", () => {
    expect(play(dblOptions, ["ss", "s", "s", "s", "s", "s"]).deathTicks).toEqual([35, 85, 85, 85, 85, 87]);
  });

  it("hides from the 12s, 42s and 48s healers and lures the 54s healer", () => {
    expect(results.flatMap((result) => result.notes)).toEqual([]);
  });
});

describe("W10 X 69s preset", () => {
  const X_69S = preset("X 69s", 10);

  it("has the main cape on 60.0 when the last reserve spawns then", () => {
    const fixed = { runners: "s w", healers: { 2: "h 2 h (20,0)" } };
    const { notes, waveEndTick } = playFixed(X_69S, fixed);
    expect(notes.map(({ label }) => label)).toContain("caped at 60.0 for a 60 spawn");
    expect(waveEndTick).toBe(waveTick(76.2));
  });

  it("has the main cape cooking for the healer player's 72+ after a late restock", () => {
    let called = false;
    let stall: string | null = null;
    const fixed = { runners: "e", healers: { 2: "h 2 h (-13,95) 31.2(53,-5)" } };
    const { waveEndTick } = playFixed(X_69S, fixed, (game) => {
      called ||= game.messages.some(({ text }) => text === "72+");
      stall = game.scrollerStall;
    });
    expect(called).toBe(true);
    expect(stall).toBe("cooking-cape");
    expect(waveEndTick).toBe(waveTick(72.0));
  });
});
