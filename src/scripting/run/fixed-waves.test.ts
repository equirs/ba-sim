import { describe, expect, it } from "vitest";
import type { FixedChoices } from "../../sim/rolls/fixed-choices";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../../strategies/catalog";
import { presetWave } from "../preset";
import { play } from "./sweep";

function playFixed(seed: number, fixedChoices: FixedChoices, movements: readonly string[] = []) {
  const wave = { ...presetWave(preset("Standard", 1)), depth: 1, attackersPotted: true, seed };
  return play({ ...wave, game: { fixedChoices } }, movements);
}

describe("a wave with fixed choices", () => {
  it("plays the same for every seed", () => {
    const { waveEndTick, deathTicks, healerDeathTicks, notes } = playFixed(1, {});
    expect(waveEndTick).toBe(waveTick(30.0));
    for (const seed of [2, 3]) {
      expect(playFixed(seed, {})).toMatchObject({ waveEndTick, deathTicks, healerDeathTicks, notes });
    }
  });

  it("fails when a choice is never used", () => {
    expect(() => playFixed(1, {}, ["ssssssss"])).toThrow(/choices never used: runner 1 moving/);
  });
});
