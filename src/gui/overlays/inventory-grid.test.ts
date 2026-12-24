import { describe, expect, it } from "vitest";
import { ItemDrag } from "../../ui/input/item-drag";
import type { GuiCanvas } from "../gui-canvas";
import type { SidePanelLayout } from "../tabs/side-panel-layout";
import { InventoryGrid, type InventoryGridFrame, type InventoryGridOptions } from "./inventory-grid";

const OPTIONS: InventoryGridOptions = {
  showItem: true,
  showGrid: true,
  showHighlight: true,
  gridColor: { r: 255, g: 255, b: 255, a: 45 },
  highlightColor: { r: 0, g: 255, b: 0, a: 45 },
};
const LAYOUT = { content: { x: 0, y: 0 } } as SidePanelLayout;
// slot 0's top-left corner, from the inventory's slot spacing
const SLOT_0 = { x: 16, y: 8 };
const SLOT_1 = { x: 58, y: 8 };
const DELAY_MS = 100;

// a canvas that records fills by color and icons by alpha
function recordingCanvas(): { canvas: GuiCanvas; fills: string[]; previews: number[] } {
  const fills: string[] = [];
  const previews: number[] = [];
  const ctx = {
    fillStyle: "",
    globalAlpha: 1,
    fillRect() {
      fills.push(this.fillStyle);
    },
    drawImage() {
      previews.push(this.globalAlpha);
    },
  };
  const assets = { items: { tofu: "tofu", worms: "worms" }, selectedItems: {}, variantIcons: new Map() };
  return { canvas: { ctx, assets } as unknown as GuiCanvas, fills, previews };
}

function frame(drag: ItemDrag, pointer: { x: number; y: number }, now: number): InventoryGridFrame {
  const slots = ["tofu", "worms", ...Array.from({ length: 26 }, () => null)] as const;
  return { layout: LAYOUT, tab: "inventory", drag, slots, quantityAt: () => 1, collectorLevel: 5, pointer, now };
}

function pressedDrag(): ItemDrag {
  const drag = new ItemDrag(() => DELAY_MS / 20);
  drag.press(0, { x: SLOT_0.x + 5, y: SLOT_0.y + 5 }, 0);
  return drag;
}

describe("InventoryGrid", () => {
  it("shows nothing before the drag delay", () => {
    const { canvas, fills } = recordingCanvas();
    new InventoryGrid().draw(canvas, frame(pressedDrag(), { x: SLOT_1.x + 5, y: SLOT_1.y + 5 }, DELAY_MS), OPTIONS);
    expect(fills).toEqual([]);
  });

  it("shows nothing until the pointer moves 5 pixels", () => {
    const { canvas, fills } = recordingCanvas();
    new InventoryGrid().draw(canvas, frame(pressedDrag(), { x: SLOT_0.x + 8, y: SLOT_0.y + 8 }, DELAY_MS + 1), OPTIONS);
    expect(fills).toEqual([]);
  });

  it("highlights the slot under the pointer over the grid, and previews both items", () => {
    const { canvas, fills, previews } = recordingCanvas();
    new InventoryGrid().draw(canvas, frame(pressedDrag(), { x: SLOT_1.x + 5, y: SLOT_1.y + 5 }, DELAY_MS + 1), OPTIONS);
    expect(fills.filter((fill) => fill === "rgba(0, 255, 0, 0.17647058823529413)")).toHaveLength(1);
    expect(fills).toHaveLength(28);
    expect(previews).toEqual([0.3, 0.3]);
  });
});
