import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { preset } from "../catalog";
import { playFixed } from "../../scripting/run/play-fixed";
import { play, sweep } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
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
  // bumping runner 1 breaks the multi
  it("has the healer keep out of runner 1's way on ew", () => {
    const { deathTicks } = playFixed(preset("Reg", 10), {
      runners: "ew",
      healers: { 2: "h (50,61)" },
      until: 66.0,
    });
    expect(deathTicks.slice(1)).toEqual([105, 105, 105, 105, 105]);
  });

  it("has the healer keep out of runner 1's way on ww", () => {
    const team = { ...presetWave(preset("Reg", 10)), depth: 1, attackersPotted: true, seed: 55 };
    const { deathTicks } = play({ ...team, maxTicks: waveTick(66.0) }, ["ww", "s", "s", "s", "s", "s"]);
    expect(deathTicks.slice(1)).toEqual([105, 105, 105, 105, 105]);
  });

  it("has the defender kill the runners that never stacked", () => {
    const team = { ...presetWave(preset("Reg", 10)), depth: 1, attackersPotted: true, seed: 22 };
    const { deathTicks, allDeadTick } = play({ ...team, maxTicks: waveTick(240.0) }, []);
    expect(deathTicks.filter((tick) => tick === 105)).toEqual([]);
    expect(allDeadTick).not.toBeNull();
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

  it("feeds the runner left out of the stack on the food north-west of the trap", () => {
    expect(play(dblOptions, ["ss", "s", "s", "s", "s", "s"]).deathTicks).toEqual([35, 85, 85, 85, 85, 87]);
  });

  it("hides from the 12s, 42s and 48s healers and lures the 54s healer", () => {
    expect(results.flatMap((result) => result.notes)).toEqual([]);
  });
});

describe("W10 X 69s preset", () => {
  const options = { ...presetWave(preset("X 69s", 10)), depth: 1, attackersPotted: true };

  it("has the main cape on 60.0 when the last reserve spawns then", () => {
    const { notes, waveEndTick } = play({ ...options, seed: 157 }, []);
    expect(notes.map(({ label }) => label)).toContain("caped at 60.0 for a 60 spawn");
    expect(waveEndTick).toBe(waveTick(76.2));
  });

  it("has the main cape cooking for the healer player's 72+ after a late restock", () => {
    let called = false;
    let stall: string | null = null;
    const { waveEndTick } = play({ ...options, seed: 4 }, [], (game) => {
      called ||= game.messages.some(({ text }) => text === "72+");
      stall = game.scrollerStall;
    });
    expect(called).toBe(true);
    expect(stall).toBe("cooking-cape");
    expect(waveEndTick).toBe(waveTick(72.0));
  });
});
