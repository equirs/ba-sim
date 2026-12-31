import { describe, expect, it } from "vitest";
import { presetWave } from "../../scripting/preset";
import { permutations, play } from "../../scripting/run/sweep";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

describe("W5 Yolo", () => {
  const options = { ...presetWave(preset("Yolo", 5)), depth: 1, maxTicks: 260, attackersPotted: true };
  // the seeds and calls these tests play
  const good = {
    ...options,
    seed: 1797894745784,
    forcedCalls: { healer: ["poisoned-worms", "poisoned-tofu"] },
  } as const;
  const bad = {
    ...options,
    seed: 1797889974106,
    forcedCalls: { healer: ["poisoned-worms", "poisoned-meat"] },
  } as const;

  it("ends on 48.0 after a good yolo, on its recorded seed", () => {
    const result = play(good, ["ss", "s", "e", "s", "e"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });

  it("ends on 51.0 after a bad yolo, on its recorded seed", () => {
    const result = play(bad, ["sw", "s", "s", "ws", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(51.0));
  });

  const thirds = ["s", "e", "w"];
  it.each([
    ...thirds.map((third) => ({ name: "good yolo", third, wave: good })),
    ...thirds.map((third) => ({ name: "bad yolo", third, wave: bad })),
  ])("kills every runner by 51.0 after a $name and a 3rd that goes $third", ({ third, wave }) => {
    const late = permutations(2, 1).filter((lastTwo) => {
      const { deathTicks } = play({ ...wave, seed: 1 }, ["s", "s", third, ...lastTwo]);
      return deathTicks.some((tick) => tick === null || tick > waveTick(51.0));
    });
    expect(late).toEqual([]);
  });
});
