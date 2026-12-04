import { required } from "../dom";

/** Binds the Crosshair Cursor entry, which shows a crosshair over the game view in place of the system cursor. */
export function bindCrosshairCursor(settings: HTMLElement, view: HTMLElement): void {
  const toggle = required<HTMLInputElement>(settings, "[data-setting=plugin-crosshair-cursor]");
  const sync = () => view.classList.toggle("view--crosshair", toggle.checked);
  toggle.addEventListener("change", sync);
  sync();
}
