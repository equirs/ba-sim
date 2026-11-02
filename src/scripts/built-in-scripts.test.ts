import { describe, expect, it } from "vitest";
import { presetWave, type Preset } from "../sim/scripting/preset";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { recordWave } from "../sim/scripting/scripted-game";
import { PRESETS } from "../strategies/catalog";
import { loadBuiltInScripts } from "./built-in-scripts";

const loaded = await loadBuiltInScripts();

// the preset with each script swapped for the one loaded from its source
function fromSource(preset: Preset): Preset {
  const swap = <T extends { readonly script: ScriptInfo }>(seat: T): T => ({
    ...seat,
    script: loaded.find((info) => info.id === seat.script.id)!,
  });
  const teammates = Object.entries(preset.teammates ?? {}).map(([seat, play]) => [seat, swap(play)]);
  return { ...preset, defender: swap(preset.defender), teammates: Object.fromEntries(teammates) } as Preset;
}

describe("built-in scripts loaded from source", () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))("play as the imported ones do (%s)", (_, preset) => {
    const options = { wave: preset.wave, seed: 2, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };
    const played = (p: Preset) => {
      const { defender, teammates } = recordWave(options, presetWave(p));
      return { defender, teammates: teammates.map(({ commands }) => commands) };
    };
    expect(played(fromSource(preset))).toEqual(played(preset));
  });
});
