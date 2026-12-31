import { describe, expect, it } from "vitest";
import { waveSeconds } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { scriptOf } from "../../scripting/script-info";
import { sweep, type SweepResult } from "../../scripting/run/sweep";
import { preset } from "../catalog";
import mainStallingWithCape from "./w5-cape-main";

const cape = { ...presetWave(preset("Cape")), attackersPotted: true };
// the runners' part of the strat, with the healer seat empty, since a player chasing a healer can bump a runner
const withoutHealer = { ...cape.scripts };
delete withoutHealer.healer;
const results = sweep({ ...cape, scripts: withoutHealer, depth: 1 });
const unblocked = sweep({
  ...cape,
  scripts: { "main attacker": scriptOf(mainStallingWithCape), defender: cape.scripts.defender },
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
});
