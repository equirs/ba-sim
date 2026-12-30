import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import type { EggItem } from "../../sim/items/items";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play, sweep } from "../../scripting/run/sweep";
import { sameTile, type Tile } from "../../sim/tile";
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
      [1, 2].flatMap((seed) =>
        ["s", "e", "w"].map(
          (first) => [egg, `${name} healers on seed ${seed}`, first, { seed, healerControl: control }] as const,
        ),
      ),
    ),
  );

  it.each(cases)("ends at 42.0 on a %s call, with %s and a first runner that goes %s", (egg, _, first, wave) => {
    for (const result of sweep({
      ...options,
      ...wave,
      prefix: [first],
      forcedCalls: { collector: [egg] },
    })) {
      expect(result.failures).toEqual([]);
      expect(result.waveEndTick).toBe(waveTick(42.0));
    }
  });
});

describe("a late defender on green in earlies wave 3", () => {
  const collector = ["green-egg"] as const satisfies readonly EggItem[];
  const team = { ...presetWave(preset("Earlies", 3)), attackersPotted: true, forcedCalls: { collector } };
  const options = { ...team, seed: 1, depth: 1, maxTicks: 120 };

  it.each([
    { first: "e", bonesKit: false, calls: ["36.6"] },
    { first: "s", bonesKit: false, calls: [] },
    { first: "e", bonesKit: true, calls: [] },
  ])("types $calls after a first $first runner, with jogre bones $bonesKit", ({ first, bonesKit, calls }) => {
    const typed = new Set<string>();
    play({ ...options, bonesKit }, [first], (game) => {
      const times = game.messages.filter(({ from, text }) => from === game.defender && /^\d/.test(text));
      times.forEach(({ text }) => typed.add(text));
    });
    expect([...typed]).toEqual(calls);
  });

  it.each(["e", "w"])("still ends at 42.0 without jogre bones, with a first runner that goes %s", (first) => {
    for (const result of sweep({ ...options, bonesKit: false, prefix: [first] })) {
      expect(result.failures).toEqual([]);
      expect(result.waveEndTick).toBe(waveTick(42.0));
    }
  });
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

  // the healer standing on the 12s runner's corner tile as it sets off for the trap food would cost the wave 6s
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

  // held for runners on its catch tile, the healer would feed a 12s healer on the defender late
  it("feeds the 12s healer in its window when it goes to the defender after a south runner", () => {
    let onDefender = false;
    let fedOn = Infinity;
    play({ ...options, seed: 7 }, ["s", "s", "e", "e"], (game) => {
      const twelve = game.healers.list.find(({ id }) => id === 2);
      onDefender ||= twelve?.target?.kind === "player" && twelve.target.player === game.defender;
      if (fedOn === Infinity && (twelve?.foodsEaten ?? 0) > 0) {
        fedOn = game.ticks;
      }
    });
    expect(onDefender).toBe(true);
    expect(fedOn).toBeLessThanOrEqual(waveTick(14.4));
  });

  it("keeps the defender from phasing the healer by the cave on the way back from the logs", () => {
    let healerAt: Tile | null = null;
    const phasedOn: number[] = [];
    play({ ...options, seed: 1 }, ["s", "s", "e", "e"], (game) => {
      const at = healerAt;
      if (
        at !== null &&
        game.ticks > waveTick(17.4) &&
        game.defender.stepsThisTick.some((step) => sameTile(step, at))
      ) {
        phasedOn.push(game.ticks);
      }
      healerAt = game.participants.find(({ role }) => role === "healer")!.player.position;
    });
    expect(phasedOn).toEqual([]);
  });

  // the healer walking back to the cave through the defender on the south-west food would let the 3rd runner eat before
  // the multikill
  it("keeps the healer from phasing the defender on the south-west food", () => {
    const result = play({ ...options, seed: 269 }, ["e", "e", "e", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.8));
  });

  // the defender's fix, where the reserves spawn on time without the main's mind shield
  it("ends at 46.2 on e e e e when the defender fixes e e", () => {
    const fixed = { ...presetWave(preset("Eggless", 3), { params: { defender: { fixEE: true } } }), depth: 1 };
    const result = play({ ...fixed, maxTicks: 120, attackersPotted: true, seed: 1797013919208 }, ["e", "e", "e", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(46.2));
  });

  // the solo defender with an idle collector, where the main doesn't stall the reserves. A west 24s runner takes the
  // way back around it.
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
