import { chatModalOf } from "../../gui/chat/chat-modal";
import { mainModalOf, scrollerInterfaceOf } from "../../gui/interfaces/main-modals";
import type { Timeline } from "../../timeline";
import { isTextField } from "../dom";

/**
 * Closes the viewed scroller's open interface or the modal over the game view with Escape, or a dialog in the chatbox
 * with Space, as the client does.
 * Holding Escape repeats, which forcing mains use to close interfaces as they open.
 */
export function bindInterfaceKeys(timeline: Timeline): void {
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || isTextField(event.target)) {
      return;
    }
    const { game, player } = timeline;
    const closes =
      event.key === "Escape"
        ? scrollerInterfaceOf(game, player) !== null || mainModalOf(game, player) !== null
        : event.key === " " && chatModalOf(game, player)?.kind === "dialog";
    if (closes) {
      event.preventDefault();
      timeline.push({ type: "close-interface" });
    }
  });
}
