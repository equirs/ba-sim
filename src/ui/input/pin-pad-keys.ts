import type { ClientGui } from "../../gui/client-gui";
import type { Timeline } from "../../timeline";
import { isTextField } from "../dom";

/** Types the viewed player's PIN on their open bank PIN pad with the digit keys, as RuneLite's Bank plugin does. */
export function bindPinPadKeys(timeline: Timeline, gui: () => ClientGui | null): void {
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.repeat || isTextField(event.target)) {
      return;
    }
    const pad = gui();
    if (pad === null || timeline.player.pinPadOpenedOn === null || !/^\d$/.test(event.key)) {
      return;
    }
    event.preventDefault();
    const command = pad.pinPad.key(timeline.player, event.key);
    if (command !== null) {
      timeline.push(command);
    }
  });
}
