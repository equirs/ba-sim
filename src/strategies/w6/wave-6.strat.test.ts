import { describe, expect, it } from "vitest";
import { waveSeconds } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play } from "../../scripting/run/sweep";
import { preset } from "../catalog";

describe("60s wave 6", () => {
  // these tests play the 2x code
  const twoX = { params: { healer: { twoX: true } } };
  const options = { ...presetWave(preset("60s"), twoX), depth: 1, attackersPotted: true };
  const end = (seed: number, movements: string) =>
    waveSeconds(play({ ...options, seed }, movements.split(" ")).allDeadTick!);

  it("kills every runner by 57.0 when they all go south", () => {
    expect(end(1, "s s s s s s")).toBeCloseTo(57.0);
  });

  it("kills every runner by 57.0 in the recorded wave the strat came from", () => {
    expect(end(1793422564605, "ss sw e ss w s")).toBeCloseTo(57.0);
  });

  it("ends the wave by 60.0 on the recording's seed and on all south waves", () => {
    const wave = (seed: number, movements: string) =>
      waveSeconds(play({ ...options, depth: 2, seed }, movements.split(" ")).waveEndTick!);
    expect(wave(1793902025263, "es e w e s s")).toBeLessThanOrEqual(60);
    expect(wave(1, "s s s s s s")).toBeLessThanOrEqual(60);
  });
});
