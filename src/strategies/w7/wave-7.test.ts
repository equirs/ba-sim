import { describe, expect, it } from "vitest";
import { presetWave } from "../../scripting/preset";
import { play } from "../../scripting/run/sweep";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const options = { ...presetWave(preset("X", 7)), depth: 1, attackersPotted: true };

describe("W7 Reg", () => {
  it("has the defender feed runners that the multi missed", () => {
    const team = { ...presetWave(preset("Reg", 7)), depth: 1, attackersPotted: true, seed: 275 };
    const { notes, allDeadTick } = play({ ...team, maxTicks: waveTick(120.0) }, []);
    expect(notes.map(({ label }) => label)).toContain("fed leftover runners");
    // 108.6 without the food
    expect(allDeadTick).toBeLessThan(waveTick(96.0));
  });
});

describe("W7 X", () => {
  it("has the 2a chase down fighters that went east", () => {
    const { waveEndTick } = play({ ...options, seed: 1798411733104 }, []);
    expect(waveEndTick).toBe(waveTick(66.0));
  });

  it("has the main dark bow a 42s fighter that wandered out of view", () => {
    const { waveEndTick } = play({ ...options, seed: 1798412613579 }, []);
    expect(waveEndTick).toBe(waveTick(66.0));
  });

  it("has the healer leave the 54s for a 48s that wandered off, and skip the 42s", () => {
    const wave = { ...options, seed: 326, maxTicks: waveTick(72.0) };
    const { notes, fedOn } = playFed(wave);
    const leftOn = notes.find(({ label }) => label === "left the 54s for healer 6")?.tick;
    expect(leftOn).toBe(waveTick(60.0));
    expect(fedOn(5).filter((tick) => tick > leftOn!)).toEqual([]);
    expect(fedOn(6).filter((tick) => tick > leftOn!).length).toBe(4);
  });

  it("has the healer feed the reserves on time before a 24s that follows an attacker out west", () => {
    const { notes, fedOn } = playFed({ ...options, seed: 54 });
    expect(fedOn(5)[0]).toBeLessThanOrEqual(waveTick(46.2));
    expect(fedOn(6)[0]).toBeLessThanOrEqual(waveTick(50.4));
    const wentOn = notes.find(({ label }) => label === "went west for the 24s")!.tick;
    expect(fedOn(4).at(-1)).toBeGreaterThan(wentOn);
  });

  it("shoots a last runner that wanders instead of finding the trap food", () => {
    const { allDeadTick } = play({ ...options, seed: 5, maxTicks: waveTick(120) }, ["w", "s", "w", "w", "w", "w"]);
    expect(allDeadTick).toBeLessThanOrEqual(waveTick(72.0));
  });
});

// plays the wave, and returns its notes and the ticks each healer ate on
function playFed(wave: typeof options & { seed: number; maxTicks?: number }) {
  const eaten = new Map<number, number[]>();
  const { notes } = play(wave, [], (game) => {
    for (const { id, foodsEaten } of game.healers.list) {
      const ticks = eaten.get(id) ?? [];
      eaten.set(id, foodsEaten > ticks.length ? [...ticks, game.ticks] : ticks);
    }
  });
  return { notes, fedOn: (id: number) => eaten.get(id) ?? [] };
}
