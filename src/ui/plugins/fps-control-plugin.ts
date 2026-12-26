import { required } from "../dom";
import { isPluginOn } from "./plugin-switches";

const DEFAULT_TARGET = 50;

/** The FPS Control plugin's settings, read as they stand each frame. */
export class FpsControlPlugin {
  private readonly enabled: HTMLInputElement;
  private readonly limited: HTMLInputElement;
  private readonly target: HTMLInputElement;
  private readonly indicator: HTMLInputElement;

  constructor(root: HTMLElement) {
    const field = (setting: string) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
    this.enabled = field("plugin-fps-control");
    this.limited = field("fps-limit");
    this.target = field("fps-max");
    this.indicator = field("fps-indicator");
  }

  get showsIndicator(): boolean {
    return isPluginOn(this.enabled) && this.indicator.checked;
  }

  /** The FPS limit, or null for none. */
  get limit(): number | null {
    if (!isPluginOn(this.enabled) || !this.limited.checked) {
      return null;
    }
    // a field still being typed in can be blank or out of range
    const target = this.target.valueAsNumber;
    return Number.isFinite(target) ? Math.max(target, Number(this.target.min)) : DEFAULT_TARGET;
  }
}
