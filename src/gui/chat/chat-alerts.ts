import type { GameMessage } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { tabOf, type ChatFilters, type ChatTab } from "./chat-filters";

// a tab turns blue a cycle short of half a second after its message, then blinks every half second
const CYCLE_MS = 20;
const DELAY = 24 * CYCLE_MS;
const BLINK = 25 * CYCLE_MS;
// how many half seconds the blinking lasts, after which the tab stays blue
const BLINKS = 8;

/** The chat as of a frame: its wave tick, and the messages that can reach the viewer. */
export interface ChatFrame {
  readonly tick: number;
  readonly messages: readonly GameMessage[];
  readonly viewer: Player;
}

/** The tabs with messages the player hasn't seen, which flash blue until opened. */
export class ChatAlerts {
  // when each tab's flash started
  private readonly started = new Map<ChatTab, number>();
  private last = { tick: Infinity, messages: 0 };

  constructor(private readonly filters: ChatFilters) {}

  /** Starts a flash for each new message in a tab that isn't open. Going back in the wave ends every flash. */
  update({ tick, messages, viewer }: ChatFrame, now: number): void {
    if (tick < this.last.tick) {
      this.started.clear();
    } else {
      messages.slice(this.last.messages).forEach((message) => this.alert(message, viewer, now));
    }
    this.last = { tick, messages: messages.length };
  }

  /** Ends the tab's flash, or every flash for the All tab. */
  stop(tab: ChatTab): void {
    if (tab === "all") {
      this.started.clear();
    } else {
      this.started.delete(tab);
    }
  }

  isBlue(tab: ChatTab, now: number): boolean {
    const started = this.started.get(tab);
    if (started === undefined || now < started + DELAY) {
      return false;
    }
    const blinks = Math.floor((now - started - DELAY) / BLINK);
    return blinks >= BLINKS || blinks % 2 === 0;
  }

  private alert(message: GameMessage, viewer: Player, now: number): void {
    const tab = tabOf(message);
    const { open } = this.filters;
    if (open !== "all" && open !== tab && !this.started.has(tab) && this.filters.lets(message, viewer)) {
      this.started.set(tab, now);
    }
  }
}
