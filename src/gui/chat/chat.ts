import type { Point } from "../../render/camera";
import type { DisplayOptions } from "../../render/view";
import type { GameMessage } from "../../sim/game";
import { showsInChatbox } from "../../sim/wave/chat";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { GuiCanvas, Size } from "../gui-canvas";
import type { GuiFrame } from "../gui-frame";
import { ChatAlerts } from "./chat-alerts";
import { ChatFilters } from "./chat-filters";
import { ChatScroll } from "./chat-scroll";
import { chatTabAt, chatTabOptions } from "./chat-tab-bar";
import { CHAT_LINES_HEIGHT, chatScrollbar, chatScrollHeight, drawChatbox, inChatbox, inChatLines } from "./chatbox";

/** The chatbox with its tabs and its scroll, which the mouse wheel only changes with its setting on. */
export class Chat {
  readonly scroll: ChatScroll;
  readonly filters: ChatFilters;
  private readonly alerts: ChatAlerts;
  // the last frame's messages
  private messages: readonly GameMessage[] = [];

  constructor(
    private readonly display: DisplayOptions,
    private readonly size: () => Size,
    storage: Storage | null,
  ) {
    this.filters = new ChatFilters(storage);
    this.alerts = new ChatAlerts(this.filters);
    this.scroll = new ChatScroll(CHAT_LINES_HEIGHT, () => chatScrollbar(size(), display.chatScrollbarLeft));
  }

  /** Returns whether only the tab bar shows. An interface in the chatbox opens it. */
  isCollapsed(modalOpen: boolean): boolean {
    return this.filters.open === null && !modalOpen;
  }

  /** Returns whether the chatbox covers the point. One with an interface open in it takes every click on it. */
  covers(point: Point, modalOpen: boolean): boolean {
    const { transparentChatbox, clickThroughChatbox, chatScrollbarLeft } = this.display;
    return inChatbox(this.size(), point, {
      clickThrough: transparentChatbox && clickThroughChatbox && !modalOpen,
      scrollbarLeft: chatScrollbarLeft,
      collapsed: this.isCollapsed(modalOpen),
    });
  }

  /** Returns the options of the tab button under the point, the first of which acts as a click, or null off them. */
  tabOptionsAt(point: Point): MenuOption[] | null {
    const tab = chatTabAt(this.size(), point);
    if (tab === null) {
      return null;
    }
    return chatTabOptions(tab, this.filters, {
      press: () => {
        this.filters.press(tab);
        this.alerts.stop(tab);
      },
      clear: () => this.filters.clear(tab, this.messages),
    });
  }

  /** Presses the scrollbar at the point, if it shows there, and returns whether it does. */
  pressScrollbar(point: Point, now: number): boolean {
    return this.filters.open !== null && this.scroll.press(point, now);
  }

  /** Scrolls by wheel notches if the setting allows it and the point is on the chat, and returns whether it did. */
  wheel(view: Size, point: Point, notches: number): boolean {
    if (!this.display.scrollChatWithWheel || this.filters.open === null || !inChatLines(view, point)) {
      return false;
    }
    this.scroll.wheel(notches);
    return true;
  }

  /**
   * Draws the chatbox with the player's messages at the scroll, after scrolling for a held arrow. The live pointer is
   * the one the tab bar's hover shows, which an open menu hides.
   */
  draw(canvas: GuiCanvas, frame: GuiFrame, at: { livePointer: Point | null; modalOpen: boolean; now: number }): void {
    const { game, player } = frame;
    this.messages = game.messages.filter((message) => showsInChatbox(message, player));
    this.alerts.update({ tick: game.ticks, messages: this.messages, viewer: player }, at.now);
    const messages = this.messages.filter((message) => this.filters.shows(message, player));
    this.scroll.setScrollHeight(chatScrollHeight(messages.length));
    this.scroll.hold(frame.pointer, at.now);
    drawChatbox(canvas, {
      messages,
      tabs: { filters: this.filters, isBlue: (tab) => this.alerts.isBlue(tab, at.now) },
      name: frame.name,
      names: new Map(game.participants.map((seat) => [seat.player, seat.name])),
      typed: frame.typed,
      pointer: at.livePointer,
      transparent: this.display.transparentChatbox,
      messageTimes: this.display.showMessageTimes,
      scrollbarLeft: this.display.chatScrollbarLeft,
      scrolledUp: this.scroll.scrolledUp,
      scrollbar: this.scroll.place(),
      modalOpen: at.modalOpen,
    });
  }
}
