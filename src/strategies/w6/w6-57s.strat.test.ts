import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play, sweep } from "../../scripting/run/sweep";
import { preset } from "../catalog";

describe("57s wave 6", () => {
  const options = { ...presetWave(preset("57s")), depth: 1, maxTicks: 220, attackersPotted: true };

  const moves = ["s", "e", "w"];
  const firstTwo = moves.flatMap((first) => moves.map((second) => [first, second] as const));

  it.each(firstTwo)("ends at 57.0 whatever runners 3 and 4 do first after %s and %s", (first, second) => {
    for (const result of sweep({
      ...options,
      healerControl: HEALER_SCENARIOS.best,
      seed: 1,
      runners: 4,
      prefix: [first, second],
    })) {
      expect(result.failures).toEqual([]);
      expect(result.waveEndTick).toBe(waveTick(57.0));
      expect(result.notes.filter(({ label }) => label.startsWith("seen"))).toEqual([]);
    }
  });

  it("ends at 57.0 with the main's stall and the team's eggs, on any healer scenario", () => {
    const recorded = {
      ...options,
      seed: 3,
      forcedCalls: {
        collector: ["blue-egg", "red-egg"],
        defender: ["tofu", "crackers"],
        healer: ["poisoned-tofu", "poisoned-meat"],
      },
    } as const;
    for (const healerControl of Object.values(HEALER_SCENARIOS)) {
      const result = play({ ...recorded, healerControl }, ["s", "s", "s", "s", "es", "s"]);
      expect(result.waveEndTick).toBe(waveTick(57.0));
    }
  });
});
