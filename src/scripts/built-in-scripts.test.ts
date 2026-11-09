import { describe, expect, it } from "vitest";
import { presetWave, type Preset } from "../sim/scripting/preset";
import { recordWave } from "../sim/scripting/scripted-game";
import { PRESETS } from "../strategies/catalog";
import { loadBuiltInScripts } from "./built-in-scripts";

const loaded = await loadBuiltInScripts();

// the preset with each script swapped for the one loaded from its source
function fromSource(preset: Preset): Preset {
  const seats = Object.entries(preset.seats).map(([seat, chosen]) => [
    seat,
    { ...chosen, script: loaded.find((info) => info.id === chosen.script.id)! },
  ]);
  return { ...preset, seats: Object.fromEntries(seats) };
}

describe("built-in scripts loaded from source", () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))("play as the imported ones do (%s)", (_, preset) => {
    const options = { wave: preset.wave, seed: 2, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };
    const played = (p: Preset) => recordWave(options, presetWave(p)).seats.map(({ commands }) => commands);
    expect(played(fromSource(preset))).toEqual(played(preset));
  });
});
