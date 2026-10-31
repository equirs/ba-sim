import { describe, expect, it } from "vitest";
import { inSidePanel, panelOrigin, slotAt, tabAt } from "./side-panel";

const view = { width: 1040, height: 750 };
const { x, y } = panelOrigin(view);

describe("side panel", () => {
  it("sits in the view's bottom-right corner", () => {
    expect(panelOrigin(view)).toEqual({ x: 1040 - 241, y: 750 - 335 });
    expect(inSidePanel(view, { x: x - 1, y })).toBe(false);
    expect(inSidePanel(view, { x, y })).toBe(true);
  });

  it("finds inventory slots row by row, 36 by 32 pixels every 42 by 36", () => {
    expect(slotAt(view, { x: x + 41, y: y + 45 })).toBe(0);
    expect(slotAt(view, { x: x + 41 + 42 * 3 + 35, y: y + 45 })).toBe(3);
    expect(slotAt(view, { x: x + 41, y: y + 45 + 36 * 6 + 31 })).toBe(24);
  });

  it("misses the gaps between slots and the panel's edges", () => {
    expect(slotAt(view, { x: x + 41 + 37, y: y + 45 })).toBeNull();
    expect(slotAt(view, { x: x + 41, y: y + 45 + 33 })).toBeNull();
    expect(slotAt(view, { x: x + 10, y: y + 10 })).toBeNull();
  });

  it("finds the inventory and emotes tab icons", () => {
    expect(tabAt(view, { x: x + 104, y })).toBe("inventory");
    expect(tabAt(view, { x: x + 170, y: y + 298 + 35 })).toBe("emotes");
    expect(tabAt(view, { x: x + 4, y })).toBeNull();
  });
});
