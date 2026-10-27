import type { Timeline } from "../timeline";
import type { GameMessage } from "../sim/game";

const SHOWN = 5;

/** Shows the latest game messages, like the OSRS chatbox. */
export class MessageLog {
  private shown: readonly GameMessage[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly timeline: Timeline,
  ) {}

  update(): void {
    const messages = this.timeline.game.messages;
    if (messages.at(-1) === this.shown.at(-1) && messages.length === this.shown.length) {
      return;
    }
    this.shown = [...messages];
    this.root.replaceChildren(
      ...messages.slice(-SHOWN).map((message) => {
        const line = document.createElement("div");
        line.textContent = message.text;
        return line;
      }),
    );
  }
}
