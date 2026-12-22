import { required } from "../dom";
import { isPluginOn } from "./plugin-switches";

/** Binds the Crosshair Cursor entry, which shows a crosshair over the game view in place of the system cursor. */
export function bindCrosshairCursor(settings: HTMLElement, view: HTMLElement): void {
  const toggle = required<HTMLInputElement>(settings, "[data-setting=plugin-crosshair-cursor]");
  const sync = () => view.classList.toggle("view--crosshair", isPluginOn(toggle));
  toggle.addEventListener("change", sync);
  sync();
}
