import { describe, expect, it } from "vitest";
import { ChatScroll } from "./chat-scroll";

const BAR = { x: 0, y: 0, height: 114 };
const UP_ARROW = { x: 8, y: 8 };
const DOWN_ARROW = { x: 8, y: 106 };
const OFF_BAR = { x: 100, y: 50 };

function scrolled(scrollHeight = 1000): ChatScroll {
  const scroll = new ChatScroll(BAR.height, () => BAR);
  scroll.setScrollHeight(scrollHeight);
  return scroll;
}

describe("ChatScroll", () => {
  it("scrolls 4 pixels a client cycle while an arrow is held", () => {
    const scroll = scrolled();
    scroll.press(UP_ARROW, 0);
    scroll.hold(UP_ARROW, 100);
    expect(scroll.scrolledUp).toBe(24);
  });

  it("stops scrolling while the pointer is off the held arrow", () => {
    const scroll = scrolled();
    scroll.press(UP_ARROW, 0);
    scroll.hold(OFF_BAR, 100);
    expect(scroll.scrolledUp).toBe(4);
  });

  it("stops at the bottom", () => {
    const scroll = scrolled();
    scroll.press(DOWN_ARROW, 0);
    scroll.hold(DOWN_ARROW, 100);
    expect(scroll.scrolledUp).toBe(0);
  });

  it("keeps the distance from the bottom as messages come in", () => {
    const scroll = scrolled();
    scroll.wheel(-1);
    scroll.setScrollHeight(1200);
    expect(scroll.scrolledUp).toBe(45);
  });

  it("drags the thumb to the top", () => {
    const scroll = scrolled();
    expect(scroll.place().position).toBe(1);
    expect(scroll.press({ x: 8, y: 60 }, 0)).toBe(true);
    scroll.drag({ x: 8, y: -500 });
    expect(scroll.scrolledUp).toBe(1000 - BAR.height);
  });

  it("ignores presses off the scrollbar", () => {
    expect(scrolled().press(OFF_BAR, 0)).toBe(false);
  });
});
