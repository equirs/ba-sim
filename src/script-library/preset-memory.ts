import type { ScrollOrder } from "../sim/player/scroll-order";
import type { Preset } from "../scripting/preset";
import { PRESETS, presetKey } from "../strategies/catalog";

const STORAGE_KEY = "ba-sim.last-presets";

// saved when the user picks None, so the wave doesn't go back to its first preset
const NONE = "";

/** The last preset picked for each scroll order and wave, saved in this browser. */
export class PresetMemory {
  constructor(private readonly storage: Storage | null) {}

  /** Returns the last preset picked, or the wave's first if none was or it's gone. Returns null after None is picked. */
  recall(order: ScrollOrder, wave: number): Preset | null {
    const key = this.all()[place(order, wave)];
    if (key === NONE) {
      return null;
    }
    const presets = PRESETS.filter((p) => p.scrollOrder === order && p.wave === wave);
    return presets.find((p) => presetKey(p) === key) ?? presets[0] ?? null;
  }

  /** Saves the preset, or None when null. */
  remember(order: ScrollOrder, wave: number, preset: Preset | null): void {
    const all = { ...this.all(), [place(order, wave)]: preset === null ? NONE : presetKey(preset) };
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      // storage can be blocked or full
    }
  }

  private all(): Record<string, unknown> {
    try {
      const saved: unknown = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? "{}");
      return typeof saved === "object" && saved !== null ? (saved as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
}

function place(order: ScrollOrder, wave: number): string {
  return `${order}:${wave}`;
}
