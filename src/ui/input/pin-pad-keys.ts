import type { ClientGui } from "../../gui/client-gui";
import type { Timeline } from "../../timeline";
import { isTextField } from "../dom";

/** Types the viewed player's PIN on their open bank PIN pad with the digit keys, as RuneLite's Bank plugin does. */
export function bindPinPadKeys(timeline: Timeline, gui: ClientGui): void {
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.repeat || isTextField(event.target)) {
      return;
    }
    if (timeline.player.pinPadOpenedOn === null || !/^\d$/.test(event.key)) {
      return;
    }
    event.preventDefault();
    const command = gui.pinPad.key(timeline.player, event.key);
    if (command !== null) {
      timeline.push(command);
    }
  });
}
