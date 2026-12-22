import type { Preset } from "../../sim/scripting/preset";
import { SCROLL_ORDERS, type ScrollOrder } from "../../sim/player/scroll-order";
import { PRESETS, presetKey } from "../../strategies/catalog";
import { option, required } from "../dom";

/**
 * The preset picker and the scroll order picker, which limits the presets to its own. A preset sets the wave. The
 * scroll order applies with or without a preset.
 */
export class PresetSelect {
  private readonly presets: HTMLSelectElement;
  private readonly wave: HTMLSelectElement;
  private readonly scrollOrder: HTMLSelectElement;
  private readonly presetLabel: HTMLElement;

  constructor(root: HTMLElement) {
    this.presets = required<HTMLSelectElement>(root, "[data-setting=script]");
    this.wave = required<HTMLSelectElement>(root, "[data-setting=wave]");
    this.scrollOrder = required<HTMLSelectElement>(root, "[data-setting=scroll-order]");
    this.presetLabel = required(root, "[data-team=preset-label]");
    // named rather than numbered, so a saved choice survives changes to the list
    this.presets.append(...PRESETS.map((preset) => option(presetKey(preset), `Wave ${preset.wave}: ${preset.name}`)));
    this.scrollOrder.append(...Object.keys(SCROLL_ORDERS).map((order) => option(order, order)));
    this.presets.addEventListener("change", () => {
      const preset = this.preset();
      if (preset !== null) {
        this.wave.value = String(preset.wave);
      }
    });
    this.wave.addEventListener("change", () => {
      if (this.preset()?.wave !== Number(this.wave.value)) {
        this.presets.value = "";
      }
    });
    this.scrollOrder.addEventListener("change", () => this.syncOrder());
  }

  /** Lists the scroll order's presets and drops a picked one for another order. Call it once settings are restored. */
  syncOrder(): void {
    const order = this.order();
    const others = new Set(PRESETS.filter((preset) => preset.scrollOrder !== order).map(presetKey));
    // hidden rather than removed, so restoring saved settings can pick any preset
    for (const each of this.presets.options) {
      each.hidden = others.has(each.value);
      each.disabled = each.hidden;
    }
    if (others.has(this.presets.value)) {
      this.presets.value = "";
    }
    this.presetLabel.textContent = `Preset (${order})`;
  }

  preset(): Preset | null {
    return PRESETS.find((preset) => presetKey(preset) === this.presets.value) ?? null;
  }

  order(): ScrollOrder {
    return this.scrollOrder.value in SCROLL_ORDERS ? (this.scrollOrder.value as ScrollOrder) : "AAHCD";
  }

  selectedWave(): number {
    return Number(this.wave.value);
  }

  /** Picks the wave, as if in its picker, which drops a preset for another wave. */
  setWave(wave: number): void {
    this.wave.value = String(wave);
    this.wave.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** Calls the listener when a preset is picked, with null when none is. */
  onPresetPick(listener: (preset: Preset | null) => void): void {
    this.presets.addEventListener("change", () => listener(this.preset()));
  }

  /** Calls the listener when the user picks a preset in this window. Picks synced from another window aren't trusted. */
  onUserPresetPick(listener: () => void): void {
    this.presets.addEventListener("change", (event) => {
      if (event.isTrusted && this.preset() !== null) {
        listener();
      }
    });
  }

  /** Calls the listener when the wave or scroll order changes, which changes the seats and the scripts that fit. */
  onTeamChange(listener: () => void): void {
    this.wave.addEventListener("change", listener);
    this.scrollOrder.addEventListener("change", listener);
    this.presets.addEventListener("change", listener);
  }
}
