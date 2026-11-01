import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { play, sweep } from "../sim/scripting/sweep";
import { scriptOf } from "../sim/scripting/script-info";
import waveOneCaveBlock from "./w1-cave-block";

describe("wave 1 standing west of the runner spawn, then multikilling at 24.0", () => {
  const options = { wave: 1, script: scriptOf(waveOneCaveBlock), depth: 2 };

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
