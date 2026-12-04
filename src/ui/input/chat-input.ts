import { MAX_CHAT_LENGTH, typedChat } from "../../sim/wave/chat";
import type { Timeline } from "../../timeline";
import { isTextField } from "../dom";

/**
 * Types into the chatbox's input line as the client does, and sends the line on Enter: to friends chat with a leading
 * "/", else to public chat. Keys held with ctrl or alt stay shortcuts.
 */
export class ChatInput {
  #typed = "";

  /** Takes whether typing is off, e.g. while an interface fills the chatbox. */
  constructor(
    private readonly timeline: Timeline,
    private readonly blocked: () => boolean,
  ) {
    window.addEventListener("keydown", (event) => this.onKey(event));
  }

  /** The text typed so far. */
  get typed(): string {
    return this.#typed;
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey || isTextField(event.target) || this.blocked()) {
      return;
    }
    if (event.key === "Enter") {
      const command = typedChat(this.#typed);
      this.#typed = "";
      if (command !== null) {
        this.timeline.push(command);
      }
    } else if (event.key === "Backspace") {
      this.#typed = this.#typed.slice(0, -1);
    } else if (event.key.length === 1) {
      this.#typed = (this.#typed + event.key).slice(0, MAX_CHAT_LENGTH);
    } else {
      return;
    }
    event.preventDefault();
  }
}
