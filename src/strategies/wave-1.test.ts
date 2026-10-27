import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { play, sweep, type SweepOptions } from "../sim/scripting/sweep";
import { waveOne, waveOneCaveBlock, waveOneCentreFood } from "./wave-1";

// claims from the comprehensive defender guide's wave 1 breakdown, checked by playing the strategy
function seconds(options: SweepOptions, movements: string[]): number {
  const { allDeadTick } = play(options, movements);
  return allDeadTick === null ? Infinity : waveSeconds(allDeadTick);
}

describe("wave 1 with north trap food and a Shir mainstack", () => {
  const options = { wave: 1, script: waveOne(), depth: 1 };

  it("kills W-S and W-E before 30s, as they automulti", () => {
    expect(seconds(options, ["w", "s"])).toBeLessThan(30);
    expect(seconds(options, ["w", "e"])).toBeLessThan(30);
  });

  it("kills S-S before 30s", () => {
    expect(seconds(options, ["s", "s"])).toBeLessThan(30);
  });

  it("makes E-S hard crash, since the first-east runner eats on a hard crash tick", () => {
    expect(seconds(options, ["e", "s"])).toBeGreaterThan(30);
  });
});

describe("wave 1 with trap food on the centre tile", () => {
  it("keeps E-S from hard crashing", () => {
    expect(seconds({ wave: 1, script: waveOneCentreFood, depth: 1 }, ["e", "s"])).toBeLessThan(30);
  });
});

describe("wave 1 standing west of the runner spawn, then multikilling at 24.0", () => {
  const options = { wave: 1, script: waveOneCaveBlock, depth: 2 };

  it("reaches the tile west of the runner spawn at 12.0, the earliest possible", () => {
    const { notes } = play(options, ["s", "s"]);
    expect(notes.find((note) => note.label === "west of the runner spawn")?.tick).toBe(20);
  });

  it("kills every two-movement permutation by 30.0", () => {
    const slowest = Math.max(...sweep(options).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))));
    expect(slowest).toBeLessThanOrEqual(30);
  });
});
