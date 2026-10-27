import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { sweep, type SweepResult } from "../sim/scripting/sweep";
import { collectorBlocking } from "./collector";
import { capeWaveFive, WEST_MOVEMENT_END } from "./wave-5";

const results = sweep({ wave: 5, script: capeWaveFive(), depth: 1 });

function slowestWithLast(direction: string, from = results): number {
  const last = (result: SweepResult) => result.movements.at(-1) === direction;
  return Math.max(...from.filter(last).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))));
}

describe("cape wave 5", () => {
  it("kills every permutation with a last south runner by 45.0", () => {
    expect(slowestWithLast("s")).toBeLessThanOrEqual(45);
  });

  // the runner reaches the trap food two ticks after the multikill
  it("kills a last east runner by 46.2", () => {
    expect(slowestWithLast("e")).toBeLessThanOrEqual(46.2);
  });

  it("kills a last unblocked west runner by 49.8 with a repair after the multikill", () => {
    expect(slowestWithLast("w")).toBeLessThanOrEqual(49.8);
  });

  it("kills a last west runner blocked by the collector by 46.2, as with a last east runner", () => {
    const collector = collectorBlocking(5, WEST_MOVEMENT_END);
    const blocked = sweep({ wave: 5, script: capeWaveFive(), depth: 1, collector });
    expect(slowestWithLast("w", blocked)).toBeLessThanOrEqual(46.2);
    expect(blocked.some((result) => result.notes.some((note) => note.label === "repaired the trap"))).toBe(false);
  });
});
