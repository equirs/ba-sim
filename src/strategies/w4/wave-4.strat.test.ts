import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play, sweep } from "../../scripting/run/sweep";
import { preset } from "../catalog";

describe("standard wave 4", () => {
  const options = { ...presetWave(preset("Standard", 4)), depth: 1, attackersPotted: true };

  it.each([1, 2].flatMap((seed) => ["s", "e", "w"].map((first) => [seed, first] as const)))(
    "ends at 42.0 on seed %i for every movement after a first runner that goes %s",
    (seed, first) => {
      for (const result of sweep({ ...options, seed, prefix: [first] })) {
        expect(result.failures).toEqual([]);
        expect(result.waveEndTick).toBe(waveTick(42.0));
      }
    },
  );

  // a bumped east first runner delays the last spawn past the 36.0 multikill, so the defender stands on the trap food
  it("ends at 48.0 on seed 104 with the last runner late", () => {
    const result = play({ ...options, seed: 104 }, []);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });

  // the permless solo strat with an idle collector
  it("ends at 42.0 on s s s w with an idle collector and the solo permless toggle", () => {
    const params = { collector: { idle: true }, defender: { soloPermless: true } };
    const solo = { ...presetWave(preset("Standard", 4), { params }), depth: 1, attackersPotted: true };
    const result = play({ ...solo, seed: 1797020829904 }, ["s", "s", "s", "w"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(42.0));
  });
});
