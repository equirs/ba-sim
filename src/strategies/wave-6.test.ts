import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { scriptOf } from "../sim/scripting/script-info";
import type { Teammate } from "../sim/scripting/scripted-game";
import { play, sweep, type SweepResult } from "../sim/scripting/sweep";
import collectorWaiting from "./collector-waiting";
import waveSixFiftySeven from "./w6-57s";
import waveSixSixty from "./w6-60s";

const teammates: Teammate[] = [{ seat: "collector", script: scriptOf(collectorWaiting) }];
const results = sweep({ wave: 6, script: scriptOf(waveSixFiftySeven), depth: 1, teammates });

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
    const late = sweep({ wave: 6, script: scriptOf(waveSixFiftySeven, { stockClick: 1.2 }), depth: 1, teammates });
    expect(late.map((result) => result.allDeadTick)).toEqual(results.map((result) => result.allDeadTick));
  });

  it("stays out of sight of the healers spawning at 12.0, 36.0 and 42.0", () => {
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });

  // from 42.0 the defender is 16 tiles from where a west movement ends, so only a teammate renders the runner there
  it("leaves a last west runner alive without a teammate near the runner spawn", () => {
    const alone = play({ wave: 6, script: scriptOf(waveSixFiftySeven), depth: 1 }, ["s", "s", "s", "s", "s", "w"]);
    expect(alone.allDeadTick).toBeNull();
    const withCollector = play({ wave: 6, script: scriptOf(waveSixFiftySeven), depth: 1, teammates }, [
      "s",
      "s",
      "s",
      "s",
      "s",
      "w",
    ]);
    expect(waveSeconds(withCollector.allDeadTick!)).toBe(55.8);
  });
});

describe("60s wave 6", () => {
  const options = { wave: 6, script: scriptOf(waveSixSixty), depth: 1, teammates };
  const end = (seed: number, movements: string) =>
    waveSeconds(play({ ...options, seed }, movements.split(" ")).allDeadTick!);

  it("kills every runner by 57.0 when they all go south", () => {
    expect(end(1, "s s s s s s")).toBeCloseTo(57.0);
  });

  // seed 4 holds runners 2 and 4 off the north food together
  it("steps off the north food so the runners held off it soft crash", () => {
    expect(end(4, "s s s s s s")).toBeCloseTo(57.0);
  });

  it("kills every runner by 57.0 in the recorded wave the strat came from", () => {
    expect(end(1793422564605, "ss sw e ss w s")).toBeCloseTo(57.0);
  });

  it("recovers a first runner that goes west twice with food west of the hammer", () => {
    const result = play({ ...options, seed: 1793424574768 }, "ww s w s s e".split(" "));
    expect(result.notes.map((note) => note.label)).toContain("recovered a ww first runner");
    expect(waveSeconds(result.allDeadTick!)).toBeCloseTo(57.0);
  });

  it("stays out of sight of the healers spawning at 12.0 and 24.0", () => {
    const notes = sweep(options).flatMap((result) => result.notes);
    expect(notes.filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });
});
