import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play } from "../../scripting/run/sweep";
import { preset } from "../catalog";

describe("W8 X", () => {
  const xOptions = { ...presetWave(preset("X", 8)), depth: 1, attackersPotted: true };

  it.each(["ws e s s s s s", "ss ew s e s s s"])("kills every runner by 67.8 on %s", (moves) => {
    const { deathTicks } = play(xOptions, moves.split(" "));
    expect(deathTicks.every((tick) => tick !== null && tick <= waveTick(67.8))).toBe(true);
  });

  it("ends on 72.0 when the 30s follows the healer player to the restock", () => {
    const wave = { ...presetWave(preset("X", 8)), depth: 1, seed: 138 };
    const { waveEndTick } = play({ ...wave, attackersPotted: true, maxTicks: waveTick(90.0) }, []);
    expect(waveEndTick).toBe(waveTick(72.0));
  });
});
