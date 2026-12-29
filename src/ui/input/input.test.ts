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
  const parts = {
    gui: {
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
  return { input, push };
}

const left = (point: { x: number; y: number }, time: number) => ({ point, button: 0, shift: false, time });

describe("releasing an inventory item before it drags", () => {
  beforeEach(() => void vi.stubGlobal("window", { addEventListener: vi.fn() }));
  afterEach(() => void vi.unstubAllGlobals());

  it("clicks the pressed item, wherever the pointer is", () => {
    const { input, push } = inventory();
    input.press(left(ITEM, 0));
    input.drag(ELSEWHERE, 40);
    input.release(left(ELSEWHERE, 60));
    expect(push).toHaveBeenCalledExactlyOnceWith({ type: "drop", slot: 0 });
  });

  it("clicks the item once the pointer moves away and back", () => {
    const { input, push } = inventory();
    input.press(left(ITEM, 0));
    input.drag(ELSEWHERE, 40);
    input.drag(ITEM, 80);
    input.release(left(ITEM, 300));
    expect(push).toHaveBeenCalledExactlyOnceWith({ type: "drop", slot: 0 });
  });
});
