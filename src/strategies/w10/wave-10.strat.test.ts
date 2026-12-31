import { describe, expect, it } from "vitest";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { preset } from "../catalog";
import { play, sweep } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
import tordontDoubleTen from "./w10-x-69s-def";
import tordontRegTen from "./w10-reg-def";

describe("W10 Reg", () => {
  const options = { wave: 10, scripts: { defender: scriptOf(tordontRegTen) }, depth: 1 };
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
});

describe("W10 X", () => {
  const results = sweep({ wave: 10, scripts: { defender: scriptOf(tordontDoubleTen) }, depth: 1 });

  it("kills four runners together on the food south-east of the trap whatever their first movements", () => {
    expect(results.every((result) => result.deathTicks.filter((tick) => tick === 85).length === 4)).toBe(true);
  });
});

describe("W10 X 69s preset", () => {
  const options = { ...presetWave(preset("X 69s", 10)), depth: 1, attackersPotted: true };

  it("ends on 69.0 on the recorded seed", () => {
    const { waveEndTick } = play({ ...options, seed: 1796674515302 }, "ws s s s w w".split(" "));
    expect(waveEndTick).toBe(waveTick(69.0));
  });
});

describe("W10 X 66s preset", () => {
  const options = { ...presetWave(preset("X 66s", 10)), depth: 1, attackersPotted: true };

  it("ends on 66.0 on the recorded seed", () => {
    const { waveEndTick } = play({ ...options, seed: 1796849384493 }, "s e s e e e".split(" "));
    expect(waveEndTick).toBe(waveTick(66.0));
  });
});
