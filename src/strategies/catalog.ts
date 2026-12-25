import type { Preset } from "../sim/scripting/preset";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { EARLY_PRESETS } from "./presets-early";
import { LATE_PRESETS } from "./presets-late";

/** The presets the UI can play, by wave, then from the easiest (slowest) strat to the hardest. */
export const PRESETS: readonly Preset[] = [...EARLY_PRESETS, ...LATE_PRESETS];

/** The built-in scripts, each in a preset. */
export const SCRIPTS: readonly ScriptInfo[] = [
  ...new Set(PRESETS.flatMap((p) => Object.values(p.seats).map((seat) => seat.script))),
];

/** Returns the preset with the name, on the wave if given, else on the first wave that has one. */
export function preset(name: string, wave?: number): Preset {
  const found = PRESETS.find((p) => p.name === name && (wave === undefined || p.wave === wave));
  if (found === undefined) {
    throw new Error(`No preset named ${name}`);
  }
  return found;
}

/** Returns the preset with the key, if there still is one. */
export function presetOfKey(key: string): Preset | undefined {
  return PRESETS.find((p) => presetKey(p) === key);
}

/** Returns a key that names the preset among all waves, since names repeat across waves (e.g. Earlies). */
export function presetKey({ name, wave }: Preset): string {
  return `${wave}:${name}`;
}
