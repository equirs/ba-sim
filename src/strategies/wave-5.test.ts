import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { presetWave } from "../sim/scripting/preset";
import { scriptOf } from "../sim/scripting/script-info";
import { sweep, type SweepResult } from "../sim/scripting/sweep";
import { preset } from "./catalog";
import mainStallingWithCape from "./w5-cape-main";

const CAPE = preset("Cape 45s");
const results = sweep({ ...presetWave(CAPE), depth: 1 });
const unblocked = sweep({
  ...presetWave(CAPE),
  teammates: [{ seat: "main attacker", script: scriptOf(mainStallingWithCape) }],
  depth: 1,
});

function slowestWithLast(direction: string, from = results): number {
  const last = (result: SweepResult) => result.movements.at(-1) === direction;
  return Math.max(
    ...from.filter(last).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))),
  );
}

describe("cape wave 5", () => {
  it("kills every permutation with a last south runner by 45.0", () => {
    expect(slowestWithLast("s")).toBeLessThanOrEqual(45);
  });

  // the runner reaches the trap food two ticks after the multikill
  it("kills a last east runner by 46.2", () => {
    expect(slowestWithLast("e")).toBeLessThanOrEqual(46.2);
  });

  it("kills a last west runner blocked by the attacker by 46.2, as with a last east runner", () => {
    expect(slowestWithLast("w")).toBeLessThanOrEqual(46.2);
    expect(results.some((result) => result.notes.some((note) => note.label === "repaired the trap"))).toBe(false);
  });

  it("kills a last unblocked west runner by 49.8 with a repair after the multikill", () => {
    expect(slowestWithLast("w", unblocked)).toBeLessThanOrEqual(49.8);
  });

  it("kills every runner as fast when stocking a tick late", () => {
    const late = sweep({ ...presetWave(CAPE, { params: { defender: { stockClick: 1.2 } } }), depth: 1 });
    expect(late.map((result) => result.allDeadTick)).toEqual(results.map((result) => result.allDeadTick));
  });

  it("stays out of sight of the healer spawning at 12.0", () => {
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });
});
