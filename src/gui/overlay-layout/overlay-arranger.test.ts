import { describe, expect, it } from "vitest";
import type { Point } from "../../render/camera";
import type { Size } from "../gui-canvas";
import { OverlayArranger, type ArrangedOverlay } from "./overlay-arranger";
import type { SnapPosition } from "./snap-corner";

const CANVAS = { width: 1000, height: 700 };
const PANEL = { width: 100, height: 40 };
// a context that draws nothing
const ctx = { strokeRect() {}, fillRect() {} } as unknown as CanvasRenderingContext2D;

// overlays that record where they last drew
function overlays(...specs: [string, SnapPosition, number][]): { list: ArrangedOverlay[]; at: Map<string, Point> } {
  const at = new Map<string, Point>();
  const list = specs.map(([name, position, priority]) => ({
    name,
    position,
    priority,
    render: (point: Point): Size => {
      at.set(name, point);
      return PANEL;
    },
  }));
  return { list, at };
}

function frame(arranger: OverlayArranger, list: readonly ArrangedOverlay[], chatCollapsed = false): void {
  arranger.begin(CANVAS, "classic", null, chatCollapsed);
  arranger.drawStacked(ctx, list);
  arranger.drawMoved(ctx, list);
}

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  } as Storage;
}

describe("OverlayArranger", () => {
  it("stacks the top-left panels down from the corner by priority, 2 pixels apart", () => {
    const { list, at } = overlays(["low", "top-left", 0.25], ["high", "top-left", 0.75]);
    frame(new OverlayArranger(null), list);
    expect([at.get("high"), at.get("low")]).toEqual([
      { x: 5, y: 20 },
      { x: 5, y: 62 },
    ]);
  });

  it("aligns a box above the chatbox's right edge by its size last frame", () => {
    const { list, at } = overlays(["box", "above-chatbox-right", 0.25]);
    const arranger = new OverlayArranger(null);
    frame(arranger, list);
    frame(arranger, list);
    expect(at.get("box")).toEqual({ x: 519 - 5 - PANEL.width, y: 700 - 165 - 5 - PANEL.height });
  });

  it("drops to just above the tab bar while the chatbox is collapsed", () => {
    const { list, at } = overlays(["box", "above-chatbox-right", 0.25]);
    const arranger = new OverlayArranger(null);
    frame(arranger, list, true);
    frame(arranger, list, true);
    expect(at.get("box")).toEqual({ x: 519 - 5 - PANEL.width, y: 700 - 23 - 5 - PANEL.height });
  });

  it("takes presses only while managing", () => {
    const { list } = overlays(["panel", "top-left", 0.25]);
    const arranger = new OverlayArranger(null);
    frame(arranger, list);
    expect(arranger.press({ x: 10, y: 30 }, 0)).toBe(false);
    arranger.setManaging(true);
    expect(arranger.press({ x: 10, y: 30 }, 0)).toBe(true);
  });

  it("moves a dragged panel and keeps it there after a reload", () => {
    const storage = memoryStorage();
    const { list, at } = overlays(["panel", "top-left", 0.25]);
    const arranger = new OverlayArranger(storage);
    frame(arranger, list);
    arranger.setManaging(true);
    arranger.press({ x: 10, y: 30 }, 0);
    arranger.drag({ x: 410, y: 310 });
    arranger.release({ x: 410, y: 310 });
    frame(arranger, list);
    expect(at.get("panel")).toEqual({ x: 405, y: 300 });
    frame(new OverlayArranger(storage), list);
    expect(at.get("panel")).toEqual({ x: 405, y: 300 });
  });

  it("snaps a panel dropped on another corner, and resets it on a right click", () => {
    const { list, at } = overlays(["panel", "top-left", 0.25]);
    const arranger = new OverlayArranger(null);
    frame(arranger, list);
    arranger.setManaging(true);
    arranger.press({ x: 10, y: 30 }, 0);
    // into the bottom-left corner, which stacks right from just above the chatbox
    arranger.drag({ x: 20, y: 500 });
    arranger.release({ x: 20, y: 520 });
    frame(arranger, list);
    frame(arranger, list);
    expect(at.get("panel")).toEqual({ x: 5, y: 700 - 165 - 5 - PANEL.height });
    arranger.press({ x: 10, y: 500 }, 2);
    frame(arranger, list);
    expect(at.get("panel")).toEqual({ x: 5, y: 20 });
  });
});
