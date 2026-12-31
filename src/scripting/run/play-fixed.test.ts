import { describe, expect, it } from "vitest";
import { sameTile, tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../../strategies/catalog";
import { presetWave } from "../preset";
import { playFixed } from "./play-fixed";
import { play } from "./sweep";

const standard = preset("Standard", 1);

describe("playFixed", () => {
  it("ends a wave on time with only the defaults", () => {
    expect(playFixed(standard).waveEndTick).toBe(waveTick(30.0));
  });

  it("plays the same for every seed", () => {
    const { deathTicks, healerDeathTicks, notes } = playFixed(standard);
    const wave = { ...presetWave(standard), depth: 0, attackersPotted: true, game: { fixedChoices: {} } };
    for (const seed of [2, 3]) {
      expect(play({ ...wave, seed }, [])).toMatchObject({ deathTicks, healerDeathTicks, notes });
    }
  });

  it("plays the choices given, and stops at the time", () => {
    const wave = { healers: { 6: "h (-16,90)" }, calls: { d: "worms" }, until: 60.0 };
    let [sawCall, roamed, lastTick] = [false, false, 0];
    const { waveEndTick } = playFixed(preset("X", 7), wave, (game) => {
      const healer = game.healers.living(6);
      sawCall ||= game.call === "worms";
      roamed ||= healer !== undefined && sameTile(healer.destination, tile(-16, 90));
      lastTick = game.ticks;
    });
    expect([sawCall, roamed, lastTick]).toEqual([true, true, waveTick(60.0)]);
    expect(waveEndTick).toBeNull();
  });

  it("fails when a choice is never used", () => {
    expect(() => playFixed(standard, { runners: "s ssssssss" })).toThrow("choices never used: runner 2 moving");
  });

  it("rejects moves that aren't directions", () => {
    expect(() => playFixed(standard, { runners: "n" })).toThrow(`"n" isn't a runner's moves`);
  });
});
