import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../sim/healers/healer-control";
import type { EggItem } from "../sim/items";
import { waveTick } from "../sim/schedule";
import { presetWave } from "../sim/scripting/preset";
import { sweep } from "../sim/scripting/sweep";
import { preset } from "./catalog";

describe("earlies wave 2", () => {
  const options = { ...presetWave(preset("Earlies")), depth: 1, maxTicks: 100 };

  const eggs = ["red-egg", "green-egg", "blue-egg"] as const satisfies readonly EggItem[];
  const cases = eggs.flatMap((egg) =>
    Object.entries(HEALER_SCENARIOS).map(([name, control]) => [egg, name, control] as const),
  );

  it.each(cases)("ends at 36.0 on a %s call, for every first movement, with %s healers", (egg, _, healerControl) => {
    for (let seed = 1; seed <= 4; seed++) {
      for (const result of sweep({ ...options, seed, healerControl, forcedCalls: { collector: [egg] } })) {
        expect(result.failures).toEqual([]);
        expect(result.waveEndTick).toBe(waveTick(36.0));
      }
    }
  });
});
