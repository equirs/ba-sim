import type { PresetMemory } from "../../script-library/preset-memory";
import type { Preset } from "../../scripting/preset";
import { SCROLL_ORDERS, type ScrollOrder } from "../../sim/player/scroll-order";
import { FORMATS, formatOf } from "../../scripting/formats";
import { preset, PRESETS, presetKey } from "../../strategies/catalog";
import { option, required } from "../dom";
import { SyncedChange } from "../settings/saved-settings";

/**
 * The preset picker and the format picker, which sets the scroll order and limits the presets to its own. A preset sets
 * the wave. The format applies with or without a preset. When the user picks a wave or format, its last preset is picked
 * too, or its first. Only trusted events count as the user's, not ones from code or another window.
 */
export class PresetSelect {
  private readonly presets: HTMLSelectElement;
  private readonly wave: HTMLSelectElement;
  private readonly scrollOrder: HTMLSelectElement;
  private readonly presetLabel: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly memory: PresetMemory,
  ) {
    this.presets = required<HTMLSelectElement>(root, "[data-setting=script]");
    this.wave = required<HTMLSelectElement>(root, "[data-setting=wave]");
    this.scrollOrder = required<HTMLSelectElement>(root, "[data-setting=scroll-order]");
    this.presetLabel = required(root, "[data-team=preset-label]");
    // named rather than numbered, so a saved choice survives changes to the list
    this.presets.append(...PRESETS.map((preset) => option(presetKey(preset), `Wave ${preset.wave}: ${preset.name}`)));
    // a first visit starts on it, and later ones restore the saved pick over it
    this.presets.value = presetKey(preset("Standard", 1));
    this.scrollOrder.append(...FORMATS.map(({ order, label }) => option(order, label)));
    this.presets.addEventListener("change", (event) => {
      const preset = this.preset();
      if (preset !== null) {
        this.wave.value = String(preset.wave);
      }
      if (event.isTrusted) {
        this.memory.remember(this.order(), this.selectedWave(), preset);
      }
    });
    this.wave.addEventListener("change", (event) => {
      if (this.preset()?.wave !== this.selectedWave()) {
        this.presets.value = "";
      }
      this.recallFor(event);
    });
    this.scrollOrder.addEventListener("change", (event) => {
      this.syncOrder();
      this.recallFor(event);
    });
  }

  /** Applies the settings restored from the last visit. */
  restored(): void {
    this.syncOrder();
    const preset = this.preset();
    if (preset !== null) {
      this.memory.remember(this.order(), this.selectedWave(), preset);
    }
  }

  // picks the wave and format's last preset, or their first, if the user changed them
  private recallFor(event: Event): void {
    const last = event.isTrusted ? this.memory.recall(this.order(), this.selectedWave()) : null;
    if (last !== null) {
      this.presets.value = presetKey(last);
      this.presets.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  // lists the format's presets and drops a picked one for another format
  private syncOrder(): void {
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
    this.presetLabel.textContent = `Preset (${formatOf(order).label})`;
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

  /** Picks the preset with its format, as if in the pickers, without a restart. */
  pick(preset: Preset): void {
    this.scrollOrder.value = preset.scrollOrder;
    this.scrollOrder.dispatchEvent(new Event("change", { bubbles: true }));
    this.presets.value = presetKey(preset);
    this.presets.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** Calls the listener when a preset is picked in this window, with null when none is. */
  onPresetPick(listener: (preset: Preset | null) => void): void {
    this.presets.addEventListener("change", (event) => {
      if (!(event instanceof SyncedChange)) {
        listener(this.preset());
      }
    });
  }

  /** Calls the listener when the user picks a wave, a format or a preset other than None. */
  onUserPick(listener: () => void): void {
    for (const select of [this.wave, this.scrollOrder, this.presets]) {
      select.addEventListener("change", (event) => {
        if (event.isTrusted && (select !== this.presets || this.preset() !== null)) {
          listener();
        }
      });
    }
  }

  /** Calls the listener when the wave or scroll order changes, which changes the seats and the scripts that fit. */
  onTeamChange(listener: () => void): void {
    this.wave.addEventListener("change", listener);
    this.scrollOrder.addEventListener("change", listener);
    this.presets.addEventListener("change", listener);
  }
}
