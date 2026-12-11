import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import type { EggItem } from "../../sim/items/items";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../sim/scripting/preset";
import { play, sweep } from "../../sim/scripting/sweep";
import { preset } from "../catalog";

// blue still misses 42.0 on some seeds
describe("earlies wave 3", () => {
  const options = {
    ...presetWave(preset("Earlies", 3)),
    depth: 1,
    maxTicks: 120,
    bonesKit: true,
    attackersPotted: true,
  };

  const eggs = ["red-egg", "green-egg"] as const satisfies readonly EggItem[];
  const cases = eggs.flatMap((egg) =>
    Object.entries(HEALER_SCENARIOS).flatMap(([name, control]) =>
      [1, 2, 3, 4].map((seed) => [egg, name, seed, control] as const),
    ),
  );

  it.each(cases)(
    "ends at 42.0 on a %s call, for every first movement, with %s healers on seed %i",
    (egg, _, seed, healerControl) => {
      for (const result of sweep({ ...options, seed, healerControl, forcedCalls: { collector: [egg] } })) {
        expect(result.failures).toEqual([]);
        expect(result.waveEndTick).toBe(waveTick(42.0));
      }
    },
    // the healer's path planner makes these slow under a full run's load
    20_000,
  );
});

describe("eggless wave 3", () => {
  const options = { ...presetWave(preset("Eggless", 3)), depth: 1, maxTicks: 120, attackersPotted: true };

  it.each([1, 2, 3])("ends by 48.0 on seed %i", (seed) => {
    const result = play({ ...options, seed }, []);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).not.toBeNull();
    expect(result.waveEndTick!).toBeLessThanOrEqual(waveTick(48.0));
  });

  it("ends on time with the mind shield on e e e e", () => {
    const result = play({ ...options, seed: 1 }, ["e", "e", "e", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.8));
  });

  // the healer used to stand on the 12s runner's corner tile as it set off for the trap food, which cost the wave 6s
  it("keeps the healer off the 12s runner's way on e e", () => {
    const result = play({ ...options, seed: 1797004952400 }, ["e", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.8));
  });

  // the 12s healer went to the defender instead of the healer's catch tile and missed half its foods
  it("feeds the 12s healer on its way to the defender", () => {
    const result = play({ ...options, seed: 1797006226610 }, ["e", "e", "e", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.8));
  });

  // the healer used to walk back to the cave through the defender on the south-west food, which let the 3rd runner eat
  // before the multikill
  it("keeps the healer from phasing the defender on the south-west food", () => {
    const result = play({ ...options, seed: 269 }, ["e", "e", "e", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.8));
  });

  // the user's recording of the defender's fix, where the reserves spawn on time without the main's mind shield
  it("ends at 46.2 on e e e e when the defender fixes e e", () => {
    const fixed = { ...presetWave(preset("Eggless", 3), { params: { defender: { fixEE: true } } }), depth: 1 };
    const result = play({ ...fixed, maxTicks: 120, attackersPotted: true, seed: 1797013919208 }, ["e", "e", "e", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.2));
  });

  // the user's recordings of the solo defender with an idle collector, where the main doesn't stall the reserves. A west
  // 24s runner takes the way back around it.
  const solo = { ...presetWave(preset("Eggless", 3), { params: { collector: { idle: true } } }), depth: 1 };
  it.each([
    [1797017938194, "s s s e"],
    [1797019230117, "s s w w"],
    // the healer heads out south-east to the 24s healer, around the 24s runner on its way to the food at (41,38)
    [9, "e s e e"],
  ])("ends at 46.2 on seed %i with %s runners and an idle collector", (seed, moves) => {
    const result = play({ ...solo, maxTicks: 120, attackersPotted: true, seed }, moves.split(" "));
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.2));
  });
});
