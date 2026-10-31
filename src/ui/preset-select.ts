import { presetWave, type Preset } from "../sim/scripting/preset";
import type { Team } from "../sim/scripting/scripted-game";
import { SCROLL_ORDERS, type ScrollOrder } from "../sim/scroll-order";
import { PRESETS } from "../strategies/catalog";
import { required } from "./dom";

/**
 * The preset picker and the scroll order picker. A preset sets the wave and scroll order, and shows its summary. The
 * scroll order applies with or without a preset.
 */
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

  /** Returns the team in the chosen scroll order, with the picked preset's scripts if there is one. */
  team(): Team {
    const preset = this.preset();
    return preset === null
      ? { scrollOrder: this.chosenOrder() }
      : presetWave(preset, { scrollOrder: this.chosenOrder() });
  }

  /** Shows the picked preset's summary, e.g. after the picks are restored from storage. */
  showPreset(): void {
    const preset = this.preset();
    // script text comes from script authors, so it only ever goes in as text
    this.summary.textContent = preset?.summary ?? "";
    this.summary.hidden = preset === null;
  }

  private preset(): Preset | null {
    return PRESETS.find((preset) => preset.name === this.presets.value) ?? null;
  }

  private chosenOrder(): ScrollOrder {
    return this.scrollOrder.value in SCROLL_ORDERS ? (this.scrollOrder.value as ScrollOrder) : "AAHCD";
  }
}

function option(value: string, text: string): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = value;
  element.textContent = text;
  return element;
}
