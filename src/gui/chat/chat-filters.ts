import type { GameMessage } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { isSpam } from "./spam";

/** The chatbox's tabs, left to right. */
export const CHAT_TABS = ["all", "game", "public", "private", "channel", "clan", "trade"] as const;
export type ChatTab = (typeof CHAT_TABS)[number];

/** What a tab's messages are filtered to, which its button shows. */
export type ChatFilter = "On" | "Filtered" | "Off" | "Hide";
const FILTERS: Record<ChatTab, readonly ChatFilter[]> = {
  all: ["On"],
  game: ["On", "Filtered"],
  public: ["On", "Off", "Hide"],
  private: ["On", "Off"],
  channel: ["On", "Off"],
  clan: ["On", "Off"],
  trade: ["On", "Off"],
};

const STORAGE_KEY = "ba-sim.chat-tabs";

/** The open chat tab and each tab's filter, which stay in local storage. */
export class ChatFilters {
  #open: ChatTab | null = "all";
  readonly #filters = new Map<ChatTab, ChatFilter>();
  #cleared = new WeakSet<GameMessage>();

  constructor(private readonly storage: Storage | null) {
    this.#load();
  }

  /** The open tab, or null while the chatbox is collapsed. */
  get open(): ChatTab | null {
    return this.#open;
  }

  /** Opens the tab, or collapses the chatbox if it's already open. */
  press(tab: ChatTab): void {
    this.#open = this.#open === tab ? null : tab;
    this.#save();
  }

  filterOf(tab: ChatTab): ChatFilter {
    return this.#filters.get(tab) ?? "On";
  }

  setFilter(tab: ChatTab, filter: ChatFilter): void {
    this.#filters.set(tab, filter);
    this.#save();
  }

  /** Hides the tab's messages so far from every tab. */
  clear(tab: ChatTab, messages: readonly GameMessage[]): void {
    messages.filter((message) => tabOf(message) === tab).forEach((message) => this.#cleared.add(message));
  }

  /** Returns whether the open tab shows the message to the viewer. The All tab shows every tab's messages. */
  shows(message: GameMessage, viewer: Player): boolean {
    const tab = tabOf(message);
    return (this.#open === "all" || this.#open === tab) && !this.#cleared.has(message) && this.lets(message, viewer);
  }

  /** Returns whether players' public chat shows over their heads. The viewer's own always does. */
  showsOverhead(player: Player, viewer: Player): boolean {
    return player === viewer || this.filterOf("public") !== "Off";
  }

  /** Returns whether the filter of the message's tab lets it through. The viewer's own messages always pass. */
  lets(message: GameMessage, viewer: Player): boolean {
    const filter = this.filterOf(tabOf(message));
    return filter === "On" || message.from === viewer || (filter === "Filtered" && !isSpam(message.text));
  }

  #save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify({ open: this.#open, filters: [...this.#filters] }));
    } catch {
      // storage can be full or blocked; the tabs still work for this visit
    }
  }

  #load(): void {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? "null") as {
        open: ChatTab | null;
        filters: [ChatTab, ChatFilter][];
      } | null;
      if (saved === null) {
        return;
      }
      this.#open = saved.open === null || CHAT_TABS.includes(saved.open) ? saved.open : "all";
      for (const [tab, filter] of saved.filters) {
        if (FILTERS[tab]?.includes(filter)) {
          this.#filters.set(tab, filter);
        }
      }
    } catch {
      // unreadable settings leave the defaults
    }
  }
}

/** Returns the tab a message belongs to. Horn calls are public chat. */
export function tabOf({ from, channel }: GameMessage): ChatTab {
  if (from === undefined) {
    return "game";
  }
  return channel === "friends" ? "channel" : "public";
}
