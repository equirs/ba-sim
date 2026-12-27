import { describe, expect, it } from "vitest";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import { play, sweep } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import { presetWave } from "../../scripting/preset";
import { PRESETS } from "../catalog";
import waveOneDefBlock from "./w1-standard-def";

describe("wave 1 defender without a collector", () => {
  const options = { wave: 1, scripts: { defender: scriptOf(waveOneDefBlock) }, depth: 2 };

  it("checks for the collector at 12.0, then reaches the tile west of the runner spawn at 13.2", () => {
    const { notes } = play(options, ["s", "s"]);
    expect(notes.find((note) => note.label === "west of the runner spawn")?.tick).toBe(waveTick(13.2));
  });

  it("kills every two-movement permutation by 30.0", () => {
    const slowest = Math.max(
      ...sweep(options).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))),
    );
    expect(slowest).toBeLessThanOrEqual(30);
  });
});

const cases = Object.entries(HEALER_SCENARIOS).flatMap(([name, control]) =>
  ["s", "e", "w"].map((first) => [name, first, control] as const),
);

describe("standard wave 1", () => {
  const preset = PRESETS.find(({ name }) => name === "Standard")!;
  const options = { ...presetWave(preset), depth: 2, attackersPotted: true };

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

  it.each([
    ["e e", true],
    ["e w", true],
    ["e s", false],
    ["s e", false],
    ["w e", false],
  ])("has the defender hold the trap on %s: %s", (moves, holds) => {
    const { notes } = play(options, moves.split(" "));
    expect(notes.some(({ label }) => label === "on the trap")).toBe(holds);
  });
});

describe("standard wave 1 with an idle collector", () => {
  const preset = PRESETS.find(({ name }) => name === "Standard")!;
  const options = { ...presetWave(preset, { params: { collector: { idle: true } } }), depth: 2, attackersPotted: true };

  it("has the defender block west of the runner spawn at 13.2", () => {
    const { notes } = play(options, ["s", "s"]);
    expect(notes.find((note) => note.label === "west of the runner spawn")?.tick).toBe(waveTick(13.2));
  });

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
