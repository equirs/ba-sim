import type { BuffOverlayOptions } from "../../gui/overlays/plugin-overlays";
import { required } from "../dom";
import { isPluginOn } from "./plugin-switches";

/** The settings of Boosts Information and Timers & Buffs, read as they stand each frame. */
export class BuffPlugins {
  private readonly boosts: HTMLInputElement;
  private readonly boostInfoBoxes: HTMLInputElement;
  private readonly compactBoosts: HTMLInputElement;
  private readonly timers: HTMLInputElement;
  private readonly divineTimers: HTMLInputElement;

  constructor(root: HTMLElement) {
    const field = (setting: string) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
    this.boosts = field("plugin-boosts");
    this.boostInfoBoxes = field("boosts-infoboxes");
    this.compactBoosts = field("boosts-compact");
    this.timers = field("plugin-timers-and-buffs");
    this.divineTimers = field("timers-divine");
  }

  /** Returns what the plugins show, with a plugin that's off showing nothing. */
  options(): BuffOverlayOptions {
    const boosts = isPluginOn(this.boosts);
    return {
      boostInfoBoxes: boosts && this.boostInfoBoxes.checked,
      compactBoosts: boosts && this.compactBoosts.checked,
      divineTimers: isPluginOn(this.timers) && this.divineTimers.checked,
    };
  }
}
