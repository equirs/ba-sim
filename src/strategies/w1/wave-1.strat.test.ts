import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { sweep } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
import { preset } from "../catalog";
import waveOneDefBlock from "./w1-standard-def";

const cases = Object.entries(HEALER_SCENARIOS).flatMap(([name, control]) =>
  ["s", "e", "w"].map((first) => [name, first, control] as const),
);

describe("wave 1 defender without a collector", () => {
  const options = { wave: 1, scripts: { defender: scriptOf(waveOneDefBlock) }, depth: 2 };

  it("kills every two-movement permutation by 30.0", () => {
    const slowest = Math.max(
      ...sweep(options).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))),
    );
    expect(slowest).toBeLessThanOrEqual(30);
  });
});

describe("standard wave 1", () => {
  const options = { ...presetWave(preset("Standard", 1)), depth: 2, attackersPotted: true };

  // a run of seeds covers every first call and first poison call
  it.each(cases)(
    "ends at 30.0 on every seed, with %s healers and a first runner that goes %s",
    (_, first, healerControl) => {
      for (let seed = 1; seed <= 12; seed++) {
        for (const result of sweep({ ...options, seed, healerControl, prefix: [first] })) {
          expect(result.failures).toEqual([]);
          expect(result.waveEndTick).toBe(waveTick(30.0));
          expect(result.healerDeathTicks.every((tick) => tick !== null)).toBe(true);
        }
      }
    },
  );
});

describe("standard wave 1 with an idle collector", () => {
  const idle = { params: { collector: { idle: true } } };
  const options = { ...presetWave(preset("Standard", 1), idle), depth: 2, attackersPotted: true };

  it.each(cases)(
    "ends at 30.0 on every seed, with %s healers and a first runner that goes %s",
    (_, first, healerControl) => {
      for (let seed = 1; seed <= 12; seed++) {
        for (const result of sweep({ ...options, seed, healerControl, prefix: [first] })) {
          expect(result.failures).toEqual([]);
          expect(result.waveEndTick).toBe(waveTick(30.0));
        }
      }
    },
  );
});
