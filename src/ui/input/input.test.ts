import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuOption } from "../menus/menu-options";
import type { ViewInputParts } from "./input-parts";
import { ViewInput } from "./input";
import { ItemDrag } from "./item-drag";

const ITEM = { x: 10, y: 10 };
const ELSEWHERE = { x: 200, y: 200 };

const drop = (slot: number): MenuOption => ({ action: "Drop", target: null, command: { type: "drop", slot } });

// an inventory whose slot 0 is at ITEM, with another item everywhere else
function inventory() {
  const push = vi.fn();
  const tabs = { open: "inventory" };
  const parts = {
    gui: {
      openTab: () => tabs.open,
      drag: new ItemDrag(),
      menu: { isOpen: false },
      loadout: null,
      replay: { closeMenu: vi.fn() },
      overlays: { arranger: { press: () => false, release: () => false, drag: vi.fn() } },
      chat: { scroll: { drag: vi.fn(), release: vi.fn() } },
      pressChatScrollbar: () => false,
      slotAt: ({ x }: { x: number }) => (x < 100 ? 0 : 1),
    },
    selection: { clear: vi.fn(), choose: vi.fn() },
    timeline: { shownInventory: ["tofu", "worms"], push },
  } as unknown as ViewInputParts;
  const area = { querySelectorAll: () => [], addEventListener: vi.fn() } as unknown as HTMLElement;
  const input = new ViewInput(area, parts);
  vi.spyOn(input.finder, "at").mockImplementation(({ x }) => [drop(x < 100 ? 0 : 1)]);
  return { input, push, tabs };
}

const left = (point: { x: number; y: number }, time: number) => ({ point, button: 0, shift: false, time });

describe("a held inventory item", () => {
  beforeEach(() => void vi.stubGlobal("window", { addEventListener: vi.fn() }));
  afterEach(() => void vi.unstubAllGlobals());

  it("clicks when released before it drags, wherever the pointer is", () => {
    const { input, push } = inventory();
    input.press(left(ITEM, 0));
    input.drag(ELSEWHERE, 40);
    input.release(left(ELSEWHERE, 60));
    expect(push).toHaveBeenCalledExactlyOnceWith({ type: "drop", slot: 0 });
  });

  it("clicks when released after the pointer moves away and back", () => {
    const { input, push } = inventory();
    input.press(left(ITEM, 0));
    input.drag(ELSEWHERE, 40);
    input.drag(ITEM, 80);
    input.release(left(ITEM, 300));
    expect(push).toHaveBeenCalledExactlyOnceWith({ type: "drop", slot: 0 });
  });

  it("clicks once as its tab closes, and not again on the release", () => {
    const { input, push, tabs } = inventory();
    input.press(left(ITEM, 0));
    input.clickHiddenItem();
    expect(push).not.toHaveBeenCalled();
    tabs.open = "equipment";
    input.clickHiddenItem();
    input.clickHiddenItem();
    input.release(left(ITEM, 300));
    expect(push).toHaveBeenCalledExactlyOnceWith({ type: "drop", slot: 0 });
  });

  it("is let go without a click when its tab closes during a drag", () => {
    const { input, push, tabs } = inventory();
    input.press(left(ITEM, 0));
    input.drag(ELSEWHERE, 200);
    tabs.open = "equipment";
    input.clickHiddenItem();
    input.release(left(ELSEWHERE, 300));
    expect(push).not.toHaveBeenCalled();
  });
});
