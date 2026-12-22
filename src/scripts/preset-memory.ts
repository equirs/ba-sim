import type { ScrollOrder } from "../sim/player/scroll-order";
import type { Preset } from "../sim/scripting/preset";
import { PRESETS, presetKey } from "../strategies/catalog";

const STORAGE_KEY = "ba-sim.last-presets";

/** The last preset picked for each scroll order and wave, saved in this browser. */
export class PresetMemory {
  constructor(private readonly storage: Storage | null) {}

  /** Returns the last preset picked, or null if there is none or it's gone. */
  recall(order: ScrollOrder, wave: number): Preset | null {
    const key = this.all()[place(order, wave)];
    return PRESETS.find((p) => p.scrollOrder === order && p.wave === wave && presetKey(p) === key) ?? null;
  }

  /** Saves the preset, or forgets the last one when null. */
  remember(order: ScrollOrder, wave: number, preset: Preset | null): void {
    const all = { ...this.all(), [place(order, wave)]: preset === null ? undefined : presetKey(preset) };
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
