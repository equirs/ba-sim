import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import { play, sweep } from "../sim/scripting/sweep";
import { scriptOf } from "../sim/scripting/script-info";
import tordontDoubleTen from "./w10-tordont-dbl";
import tordontRegTen from "./w10-tordont-reg";

const options = { wave: 10, scripts: { defender: scriptOf(tordontRegTen) }, depth: 1 };

describe("Tordont reg 10", () => {
  const results = sweep(options);

  it("kills every runner at 63.0 whatever their first movements", () => {
    const ends = new Set(results.map((result) => result.allDeadTick));
    expect([...ends].map((tick) => tick && waveSeconds(tick))).toEqual([63]);
  });

  // first movements from logged runs (2026-10-27 and 2026-10-29)
  it.each([
    [["ss", "s", "s", "w", "w", "w"], 35],
    [["se", "w", "w", "s", "s", "s"], 39],
    [["ss", "s", "s", "s", "s", "e"], 35],
  ])("kills the runners on the logged ticks for movements %j", (movements, firstDeath) => {
    expect(play(options, movements).deathTicks).toEqual([firstDeath, 105, 105, 105, 105, 105]);
  });

  it("lets a first runner that goes west twice pass unbumped", () => {
    expect(play(options, ["ww", "ss", "ss", "ss", "ss", "es"]).deathTicks).toEqual([45, 105, 105, 105, 105, 105]);
  });

  it("hides from the 12s healer, drops the 4th food before runner 2 heads for the trap food, and lures the 60s healer", () => {
    expect(results.flatMap((result) => result.notes)).toEqual([]);
  });
});

describe("Tordont dbl 10", () => {
  const dblOptions = { wave: 10, scripts: { defender: scriptOf(tordontDoubleTen) }, depth: 1 };
  const results = sweep(dblOptions);

  it("kills four runners together on the food south-east of the trap whatever their first movements", () => {
    expect(results.every((result) => result.deathTicks.filter((tick) => tick === 85).length === 4)).toBe(true);
  });

  it("feeds the runner left out of the stack on the food north-west of the trap", () => {
    expect(play(dblOptions, ["ss", "s", "s", "s", "s", "s"]).deathTicks).toEqual([35, 85, 85, 85, 85, 87]);
  });

  it("hides from the 12s, 42s and 48s healers and lures the 54s healer", () => {
    expect(results.flatMap((result) => result.notes)).toEqual([]);
  });
});
