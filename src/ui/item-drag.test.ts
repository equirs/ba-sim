import { describe, expect, it } from "vitest";
import { ItemDrag } from "./item-drag";

function pressed(): ItemDrag {
  const drag = new ItemDrag();
  drag.press(4, { x: 100, y: 100 }, 0);
  return drag;
}

describe("item drag", () => {
  it("clicks when released without moving", () => {
    expect(pressed().release(4, { x: 102, y: 101 }, 500)).toEqual({ kind: "click" });
  });

  it("holds the item in its slot until the press becomes a drag", () => {
    expect(pressed().held).toEqual({ slot: 4, offset: { x: 0, y: 0 } });
  });

  it("clicks when moved before the drag delay", () => {
    const drag = pressed();
    drag.move({ x: 140, y: 100 }, 50);
    expect(drag.dragged).toBeNull();
    expect(drag.held).toEqual({ slot: 4, offset: { x: 0, y: 0 } });
    expect(drag.release(5, { x: 140, y: 100 }, 60)).toEqual({ kind: "click" });
  });

  it("swaps onto the slot it is released over once held and moved far enough", () => {
    const drag = pressed();
    drag.move({ x: 106, y: 100 }, 120);
    expect(drag.dragged).toEqual({ slot: 4, offset: { x: 6, y: 0 } });
    expect(drag.release(9, { x: 120, y: 140 }, 300)).toEqual({ kind: "swap", from: 4, to: 9 });
    expect(drag.held).toBeNull();
  });

  it("stays a drag when moved back over its own slot, which does nothing", () => {
    const drag = pressed();
    drag.move({ x: 130, y: 100 }, 150);
    expect(drag.release(4, { x: 100, y: 100 }, 200)).toBeNull();
  });

  it("does nothing when a drag ends off the inventory", () => {
    const drag = pressed();
    drag.move({ x: 130, y: 100 }, 150);
    expect(drag.release(null, { x: 0, y: 0 }, 200)).toBeNull();
  });
});
