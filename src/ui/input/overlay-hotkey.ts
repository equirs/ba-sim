import type { ClientGui } from "../../gui/client-gui";

/**
 * Manages overlays while Alt is held, RuneLite's default drag hotkey. Stops managing when the page loses focus, since
 * the key's release never arrives then.
 */
export function bindOverlayHotkey(gui: () => ClientGui | null): void {
  for (const type of ["keydown", "keyup"] as const) {
    window.addEventListener(type, (event) => {
      if (event.key === "Alt") {
        // keeps Firefox from opening its menu bar when Alt is let go
        event.preventDefault();
        gui()?.overlays.arranger.setManaging(type === "keydown");
      }
    });
  }
  window.addEventListener("blur", () => gui()?.overlays.arranger.setManaging(false));
}
