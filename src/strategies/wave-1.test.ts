import { describe, expect, it } from "vitest";
import { waveSeconds, waveTick } from "../sim/schedule";
import { play, sweep } from "../sim/scripting/sweep";
import { scriptOf } from "../sim/scripting/script-info";
import { HEALER_SCENARIOS } from "../sim/healers/healer-control";
import { presetWave } from "../sim/scripting/preset";
import { PRESETS } from "./catalog";
import waveOneDefBlock from "./w1-def-block";

describe("wave 1 standing west of the runner spawn, then multikilling at 24.0", () => {
  const options = { wave: 1, script: scriptOf(waveOneDefBlock), depth: 2 };

  it("reaches the tile west of the runner spawn at 12.0, the earliest possible", () => {
    const { notes } = play(options, ["s", "s"]);
    expect(notes.find((note) => note.label === "west of the runner spawn")?.tick).toBe(20);
  });

  it("kills every two-movement permutation by 30.0", () => {
    const slowest = Math.max(
      ...sweep(options).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))),
    );
    expect(slowest).toBeLessThanOrEqual(30);
  });
});

describe("wave 1 with the collector blocking", () => {
  const preset = PRESETS.find(({ name }) => name === "Coll block")!;
  const options = { ...presetWave(preset), depth: 2 };

  // a run of seeds covers every first call and first poison call
  it.each(Object.entries(HEALER_SCENARIOS))(
    "ends at 30.0 on every seed and movement, with %s healers",
    (_, healerControl) => {
      for (let seed = 1; seed <= 12; seed++) {
        for (const result of sweep({ ...options, seed, healerControl })) {
          expect(result.failures).toEqual([]);
          expect(result.waveEndTick).toBe(waveTick(30.0));
          expect(result.healerDeathTicks.every((tick) => tick !== null)).toBe(true);
        }
      }
    },
  );
});
