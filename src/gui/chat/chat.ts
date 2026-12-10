import type { Point } from "../../render/camera";
import type { DisplayOptions } from "../../render/view";
import { showsInChatbox } from "../../sim/wave/chat";
import type { GuiCanvas, Size } from "../gui-canvas";
import type { GuiFrame } from "../gui-frame";
import { ChatScroll } from "./chat-scroll";
import { CHAT_LINES_HEIGHT, chatScrollbar, chatScrollHeight, drawChatbox, inChatLines } from "./chatbox";

/** The chatbox and its scroll, which the mouse wheel only changes with its setting on. */
export class Chat {
  readonly scroll: ChatScroll;

  constructor(
    private readonly display: DisplayOptions,
    size: () => Size,
  ) {
    this.scroll = new ChatScroll(CHAT_LINES_HEIGHT, () => chatScrollbar(size(), display.chatScrollbarLeft));
  }

  /** Scrolls by wheel notches if the setting allows it and the point is on the chat, and returns whether it did. */
  wheel(view: Size, point: Point, notches: number): boolean {
    if (!this.display.scrollChatWithWheel || !inChatLines(view, point)) {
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
    const messages = game.messages.filter((message) => showsInChatbox(message, player));
    this.scroll.setScrollHeight(chatScrollHeight(messages.length));
    this.scroll.hold(frame.pointer, at.now);
    drawChatbox(canvas, {
      messages,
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
