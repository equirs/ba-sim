import { presetWave, type Preset, type PresetWave } from "../sim/scripting/preset";
import { SCROLL_ORDERS, type ScrollOrder } from "../sim/scroll-order";
import { PRESETS } from "../strategies/catalog";
import { required } from "./dom";

/** The preset picker, which keeps the wave picker on the preset's wave and shows the preset's summary and scroll order. */
export class PresetSelect {
  private readonly presets: HTMLSelectElement;
  private readonly wave: HTMLSelectElement;
  private readonly scrollOrder: HTMLSelectElement;
  private readonly summary: HTMLElement;

  constructor(root: HTMLElement) {
    this.presets = required<HTMLSelectElement>(root, "[data-setting=script]");
    this.wave = required<HTMLSelectElement>(root, "[data-setting=wave]");
    this.scrollOrder = required<HTMLSelectElement>(root, "[data-setting=scroll-order]");
    this.summary = required(root, "[data-preset=summary]");
    // named rather than numbered, so a saved choice survives changes to the list
    this.presets.append(...PRESETS.map((preset) => option(preset.name, `Wave ${preset.wave}: ${preset.name}`)));
    this.scrollOrder.append(...Object.keys(SCROLL_ORDERS).map((order) => option(order, order)));
    this.presets.addEventListener("change", () => {
      const preset = this.preset();
      if (preset !== null) {
        this.wave.value = String(preset.wave);
        this.scrollOrder.value = preset.scrollOrder;
      }
      this.showPreset();
    });
    this.wave.addEventListener("change", () => {
      if (this.preset()?.wave !== Number(this.wave.value)) {
        this.presets.value = "";
        this.showPreset();
      }
    });
  }

  /** Returns the scripts for the picked preset with the chosen scroll order, or null if none is picked. */
  selected(): PresetWave | null {
    const preset = this.preset();
    return preset === null ? null : presetWave(preset, { scrollOrder: this.chosenOrder(preset) });
  }

  /** Shows the picked preset's summary, e.g. after the picks are restored from storage. */
  showPreset(): void {
    const preset = this.preset();
    // script text comes from script authors, so it only ever goes in as text
    this.summary.textContent = preset?.summary ?? "";
    this.summary.hidden = preset === null;
    this.scrollOrder.disabled = preset === null;
  }

  private preset(): Preset | null {
    return PRESETS.find((preset) => preset.name === this.presets.value) ?? null;
  }

  private chosenOrder(preset: Preset): ScrollOrder {
    return this.scrollOrder.value in SCROLL_ORDERS ? (this.scrollOrder.value as ScrollOrder) : preset.scrollOrder;
  }
}

function option(value: string, text: string): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = value;
  element.textContent = text;
  return element;
}
