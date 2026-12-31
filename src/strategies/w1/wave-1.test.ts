import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { play } from "../../scripting/run/sweep";
import { scriptOf } from "../../scripting/script-info";
import { presetWave } from "../../scripting/preset";
import { PRESETS } from "../catalog";
import waveOneDefBlock from "./w1-standard-def";

describe("wave 1 defender without a collector", () => {
  const options = { wave: 1, scripts: { defender: scriptOf(waveOneDefBlock) }, depth: 2 };

  it("checks for the collector at 12.0, then reaches the tile west of the runner spawn at 13.2", () => {
    const { notes } = play(options, ["s", "s"]);
    expect(notes.find((note) => note.label === "west of the runner spawn")?.tick).toBe(waveTick(13.2));
  });
});

describe("standard wave 1", () => {
  const preset = PRESETS.find(({ name }) => name === "Standard")!;
  const options = { ...presetWave(preset), depth: 2, attackersPotted: true };

  it.each([
    ["e e", true],
    ["e w", true],
    ["e s", false],
    ["s e", false],
    ["w e", false],
  ])("has the defender hold the trap on %s: %s", (moves, holds) => {
    const { notes } = play(options, moves.split(" "));
    expect(notes.some(({ label }) => label === "on the trap")).toBe(holds);
  });
});

describe("standard wave 1 with an idle collector", () => {
  const preset = PRESETS.find(({ name }) => name === "Standard")!;
  const options = { ...presetWave(preset, { params: { collector: { idle: true } } }), depth: 2, attackersPotted: true };

  it("has the defender block west of the runner spawn at 13.2", () => {
    const { notes } = play(options, ["s", "s"]);
    expect(notes.find((note) => note.label === "west of the runner spawn")?.tick).toBe(waveTick(13.2));
  });
});
