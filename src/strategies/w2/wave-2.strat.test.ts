import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import type { EggItem } from "../../sim/items/items";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { FORCE_NOTE } from "../../ba-sim/utils/healer/runner-heals";
import { play, sweep } from "../../scripting/run/sweep";
import { preset } from "../catalog";

describe("earlies wave 2", () => {
  const options = { ...presetWave(preset("Earlies")), depth: 1, maxTicks: 300, attackersPotted: true };

  const eggs = ["red-egg", "green-egg", "blue-egg"] as const satisfies readonly EggItem[];
  const cases = eggs.flatMap((egg) =>
    Object.entries(HEALER_SCENARIOS).flatMap(([name, control]) =>
      [1, 2].map((seed) => [egg, name, seed, control] as const),
    ),
  );

  it.each(cases)(
    "ends at 36.0 on a %s call, for every first movement, with %s healers on seed %i",
    (egg, _, seed, healerControl) => {
      for (const result of sweep({ ...options, seed, healerControl, forcedCalls: { collector: [egg] } })) {
        expect(result.failures).toEqual([]);
        // a healer's spray can heal the green's runner before 30.0, and the runner is then cured if it eats
        const healed = result.notes.some(({ label }) => label === FORCE_NOTE);
        expect(result.waveEndTick).not.toBeNull();
        if (!healed) {
          expect(result.waveEndTick).toBe(waveTick(36.0));
        }
      }
    },
  );
});

describe("eggless wave 2", () => {
  // the attackers kill the 6s fighter in time for the 18s one to spawn. On seed 69 the main leaves the 6s ranger to the
  // 2a for it
  it.each([1797723919219, 69])("ends at 40.2 on seed %i", (seed) => {
    const result = play(
      { ...presetWave(preset("Eggless", 2)), depth: 1, maxTicks: 300, attackersPotted: true, seed },
      [],
    );
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(40.2));
  });

  // the defender handles west runners itself: Henke's relure for the 6s, and a tick's block for the 12s and 24s
  const idle = { ...presetWave(preset("Eggless", 2), { params: { collector: { idle: true } } }), depth: 1 };
  it.each([
    [1797015223499, "w w w", 40.2],
    [1, "s w w", 37.8],
  ])("ends on time with an idle collector on seed %i with %s runners", (seed, moves, end) => {
    const result = play({ ...idle, maxTicks: 100, attackersPotted: true, seed }, moves.split(" "));
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(end));
  });
});
