import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play, sweep } from "../../scripting/run/sweep";
import { preset } from "../catalog";

describe("W5 54s", () => {
  const options = { ...presetWave(preset("54s", 5)), depth: 1, maxTicks: 220, attackersPotted: true };

  // a 51.0 takes good rng, so the seed only has to pass
  it("ends by 54.0 on its recorded seed and movements", () => {
    const result = play({ ...options, seed: 1793843797913 }, ["ss", "ss", "s", "e", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.allDeadTick).toBe(waveTick(45.0));
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it.each([
    { name: "two east-like runners break the trap early", movements: ["e", "s", "s", "s", "s"] },
    { name: "a late runner misses the 42.0 multikill", movements: ["s", "s", "s", "s", "e"] },
    { name: "no runner has died by 30.0", movements: ["w", "w", "s", "s", "s"] },
  ])("kills every runner by 54.0 when $name", ({ movements }) => {
    const result = play({ ...options, seed: 1 }, movements);
    expect(result.allDeadTick).toBeLessThanOrEqual(waveTick(54.0));
  });
});

describe("W5 54s west start", () => {
  const west = presetWave(preset("54s", 5), { params: { defender: { westStart: true } } });
  const options = { ...west, depth: 1, maxTicks: 220, attackersPotted: true };
  // outside the test, as in wave-5.strat.test.ts, since a full test run slows it past the timeout
  const firstCalls = sweep({ ...options, seed: 1, maxTicks: waveTick(30.0) + 1 });

  it("kills the first two runners as recorded and ends by 54.0 on its recorded seed", () => {
    const result = play({ ...options, seed: 1797553972420 }, ["es", "e", "s", "s", "e"]);
    expect(result.deathTicks.slice(0, 2)).toEqual([waveTick(28.8), waveTick(31.8)]);
    expect(result.notes.map((note) => note.label)).toContain("fake multi, then the egg launcher");
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(54.0));
  });

  it("kills a runner by 30.0 on every perm", () => {
    const late = firstCalls.filter(({ deathTicks }) => {
      return !deathTicks.some((tick) => tick !== null && tick <= waveTick(30.0));
    });
    expect(late.map(({ movements }) => movements.join(""))).toEqual([]);
  });
});
