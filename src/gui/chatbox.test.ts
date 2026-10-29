import { describe, expect, it } from "vitest";
import { inChatbox } from "./chatbox";

const VIEW = { width: 1000, height: 700 };
const MESSAGES = { x: 100, y: 620 };
const TAB_BAR = { x: 100, y: 690 };
const SCROLLBAR = { x: 500, y: 600 };

describe("chatbox", () => {
  it("keeps every click on its area when clicks don't go through", () => {
    expect([MESSAGES, TAB_BAR, SCROLLBAR].map((point) => inChatbox(VIEW, point, false))).toEqual([true, true, true]);
  });

  it("lets clicks on the messages through, but not on the tab bar or scrollbar", () => {
    expect([MESSAGES, TAB_BAR, SCROLLBAR].map((point) => inChatbox(VIEW, point, true))).toEqual([false, true, true]);
  });

  it("leaves the view above and beside it alone", () => {
    expect(inChatbox(VIEW, { x: 100, y: 500 }, false)).toBe(false);
    expect(inChatbox(VIEW, { x: 600, y: 650 }, false)).toBe(false);
  });
});
