import { describe, expect, it } from "vitest";
import { inChatbox } from "./chatbox";

const VIEW = { width: 1000, height: 700 };
const MESSAGES = { x: 100, y: 620 };
const TAB_BAR = { x: 100, y: 690 };
const SCROLLBAR = { x: 500, y: 600 };
const LEFT_SCROLLBAR = { x: 10, y: 600 };
const NO_CLICK_THROUGH = { clickThrough: false, scrollbarLeft: false, collapsed: false };
const CLICK_THROUGH = { clickThrough: true, scrollbarLeft: false, collapsed: false };

describe("chatbox", () => {
  it("keeps every click on its area when clicks don't go through", () => {
    expect([MESSAGES, TAB_BAR, SCROLLBAR].map((point) => inChatbox(VIEW, point, NO_CLICK_THROUGH))).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("lets clicks on the messages through, but not on the tab bar or scrollbar", () => {
    expect([MESSAGES, TAB_BAR, SCROLLBAR].map((point) => inChatbox(VIEW, point, CLICK_THROUGH))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("keeps clicks on the scrollbar on whichever side it is", () => {
    const left = { ...CLICK_THROUGH, scrollbarLeft: true };
    expect([LEFT_SCROLLBAR, SCROLLBAR].map((point) => inChatbox(VIEW, point, left))).toEqual([true, false]);
  });

  it("only takes clicks on its tab bar while collapsed", () => {
    const collapsed = { ...NO_CLICK_THROUGH, collapsed: true };
    expect([MESSAGES, TAB_BAR, SCROLLBAR].map((point) => inChatbox(VIEW, point, collapsed))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it("leaves the view above and beside it alone", () => {
    expect(inChatbox(VIEW, { x: 100, y: 500 }, NO_CLICK_THROUGH)).toBe(false);
    expect(inChatbox(VIEW, { x: 600, y: 650 }, NO_CLICK_THROUGH)).toBe(false);
  });
});
