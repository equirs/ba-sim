import type { DisplayOptions } from "../../render/view";

/** The client's inventory drag delay, in client cycles of 20 ms. */
export const DEFAULT_DRAG_DELAY = 5;

export type AntiDragOptions = Pick<DisplayOptions, "antiDrag" | "dragDelay" | "dragOnShiftOnly" | "dragDisableOnCtrl">;

/** Returns the inventory drag delay in client cycles that RuneLite's Anti Drag plugin sets for the held keys. */
export function dragDelay(options: AntiDragOptions, keys: HeldKeys): number {
  if (!options.antiDrag) {
    return DEFAULT_DRAG_DELAY;
  }
  // as in the plugin, control only matters without "On shift only"
  const overriding = options.dragOnShiftOnly ? keys.shift : !(options.dragDisableOnCtrl && keys.ctrl);
  return overriding ? options.dragDelay : DEFAULT_DRAG_DELAY;
}

/** Tracks whether shift and control are held down. */
export class HeldKeys {
  shift = false;
  ctrl = false;

  constructor() {
    for (const type of ["keydown", "keyup"] as const) {
      window.addEventListener(type, (event) => {
        this.shift = event.shiftKey;
        this.ctrl = event.ctrlKey;
      });
    }
    // keys released while another window has focus never send a keyup
    window.addEventListener("blur", () => {
      this.shift = false;
      this.ctrl = false;
    });
  }
}
