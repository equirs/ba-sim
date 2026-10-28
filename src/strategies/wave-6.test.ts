import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { play, sweep, type SweepResult } from "../sim/scripting/sweep";
import { collectorWaiting } from "./collector";
import { waveSixFiftySeven } from "./wave-6";

const teammates = [collectorWaiting()];
const results = sweep({ wave: 6, script: waveSixFiftySeven(), depth: 1, teammates });

function westRunnersAfterFirst(result: SweepResult): number {
  return result.movements.slice(1).filter((movement) => movement === "w").length;
}

describe("57s wave 6", () => {
  it("kills every runner by 55.8 unless four of runners 2 to 6 go west", () => {
    const failed = results.filter((result) => result.allDeadTick === null || waveSeconds(result.allDeadTick) > 55.8);
    expect(failed.length).toBeGreaterThan(0);
    expect(failed.every((result) => westRunnersAfterFirst(result) >= 4)).toBe(true);
    expect(results.filter((result) => westRunnersAfterFirst(result) >= 4)).toHaveLength(failed.length);
  });

  it("kills every runner as fast when stocking a tick late", () => {
    const late = sweep({ wave: 6, script: waveSixFiftySeven(1.2), depth: 1, teammates });
    expect(late.map((result) => result.allDeadTick)).toEqual(results.map((result) => result.allDeadTick));
  });

  it("stays out of sight of the healers spawning at 12.0, 36.0 and 42.0", () => {
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });

  // from 42.0 the defender is 16 tiles from where a west movement ends, so only a teammate renders the runner there
  it("leaves a last west runner alive without a teammate near the runner spawn", () => {
    const alone = play({ wave: 6, script: waveSixFiftySeven(), depth: 1 }, ["s", "s", "s", "s", "s", "w"]);
    expect(alone.allDeadTick).toBeNull();
    const withCollector = play({ wave: 6, script: waveSixFiftySeven(), depth: 1, teammates }, ["s", "s", "s", "s", "s", "w"]);
    expect(waveSeconds(withCollector.allDeadTick!)).toBe(55.8);
  });
});
