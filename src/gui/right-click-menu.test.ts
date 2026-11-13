import { describe, expect, it, vi } from "vitest";
import { BitmapFont } from "./bitmap-font";
import type { GuiCanvas } from "./gui-canvas";
import { RightClickMenu } from "./right-click-menu";

// a font whose every glyph is 5 pixels wide; measuring never touches the atlas
const glyphs = Object.fromEntries(Array.from({ length: 128 }, (_, code) => [code, [0, 4, 8, 0, 0, 5] as const]));
const font = new BitmapFont({} as ImageBitmap, { ascent: 12, glyphs });
const view = { width: 800, height: 600 };
const walk = { action: "Walk here", target: null, select: () => {} };

describe("right-click menu", () => {
  it("opens centered on the pointer, a line per option plus Cancel, kept inside the view", () => {
    const menu = new RightClickMenu(font);
    menu.open([walk], { x: 400, y: 100 }, view);
    // "Choose Option" is the widest text at 13 glyphs, plus 8 pixels of padding
    const left = 400 - (13 * 5 + 8) / 2;
    expect(menu.entryAt({ x: left + 5, y: 100 + 31 })).toBe(walk);
    expect(menu.entryAt({ x: left + 5, y: 100 + 46 })?.action).toBe("Cancel");
    expect(menu.entryAt({ x: left + 5, y: 100 + 61 })).toBeNull();
    menu.open([walk], { x: 795, y: 590 }, view);
    expect(menu.entryAt({ x: 800 - 70, y: 600 - 52 + 31 })).toBe(walk);
  });

  it("draws its lines restyled each frame", () => {
    const menu = new RightClickMenu(font);
    menu.open([walk], { x: 400, y: 100 }, view);
    const drawn = vi.spyOn(font, "draw").mockImplementation(() => {});
    const ctx = { fillRect: () => {}, strokeRect: () => {}, save: () => {}, restore: () => {} };
    menu.draw({ ctx, view } as unknown as GuiCanvas, null, (entries) =>
      entries.map((entry) => (entry === walk ? { ...entry, actionColor: "#00ff00" } : entry)),
    );
    expect(drawn.mock.calls.some(([, runs]) => runs[0]?.text === "Walk here" && runs[0].color === "#00ff00")).toBe(
      true,
    );
    drawn.mockRestore();
  });

  it("draws its boxes at the menu alpha and its text opaque", () => {
    const menu = new RightClickMenu(font);
    menu.open([walk], { x: 400, y: 100 }, view);
    const ctx = new FakeContext();
    const textAlphas: number[] = [];
    const drawn = vi.spyOn(font, "draw").mockImplementation(() => void textAlphas.push(ctx.globalAlpha));
    menu.draw({ ctx, view } as unknown as GuiCanvas, null, undefined, 51);
    expect(ctx.boxAlphas).toEqual([0.2, 0.2, 0.2]);
    expect(textAlphas.every((alpha) => alpha === 1)).toBe(true);
    drawn.mockRestore();
  });

  it("stays open while the pointer is within 10 pixels of it", () => {
    const menu = new RightClickMenu(font);
    menu.open([walk], { x: 400, y: 100 }, view);
    expect(menu.isNear({ x: 400, y: 100 + 52 + 10 })).toBe(true);
    expect(menu.isNear({ x: 400, y: 100 + 52 + 11 })).toBe(false);
  });

  describe("submenu", () => {
    const unmark = { action: "Unmark", target: null, select: () => {} };
    const parent = {
      action: "Marked",
      target: { name: "Tile", kind: "tile" },
      select: () => {},
      submenu: [unmark],
    } as const;
    // the menu is 73 wide: 13 glyphs of 5 pixels, plus 8 pixels of padding
    const openAt = (view = { width: 800, height: 600 }) => {
      const menu = new RightClickMenu(font);
      menu.open([walk, parent], { x: 400, y: 100 }, view);
      return menu;
    };
    const left = 400 - 73 / 2;
    const mainLine = (line: number) => ({ x: Math.round(left) + 5, y: 100 + 31 + line * 15 });

    it("opens beside its parent line on hover, with the line's target as its title", () => {
      const menu = openAt();
      expect(menu.entryAt({ x: Math.round(left) + 78, y: 100 + 15 + 31 })).toBeNull();
      menu.hover(mainLine(1), 0);
      expect(menu.entryAt({ x: Math.round(left) + 78, y: 100 + 15 + 31 })).toBe(unmark);
      expect(menu.entryAt(mainLine(0))).toBe(walk);
    });

    it("opens on the left side when the right side passes the view's edge", () => {
      const menu = new RightClickMenu(font);
      menu.open([walk, parent], { x: 760, y: 100 }, { width: 800, height: 600 });
      menu.hover({ x: 800 - 73 + 5, y: 100 + 31 + 15 }, 0);
      expect(menu.entryAt({ x: 800 - 73 - 5, y: 100 + 15 + 31 })).toBe(unmark);
    });

    it("keeps open over its own lines and closes 300ms after moving to another line", () => {
      const menu = openAt();
      const onSubmenu = { x: Math.round(left) + 78, y: 100 + 15 + 31 };
      menu.hover(mainLine(1), 0);
      menu.hover(onSubmenu, 50);
      expect(menu.entryAt(onSubmenu)).toBe(unmark);
      menu.hover(mainLine(2), 100);
      menu.hover(mainLine(2), 399);
      expect(menu.entryAt(onSubmenu)).toBe(unmark);
      menu.hover(mainLine(2), 400);
      expect(menu.entryAt(onSubmenu)).toBeNull();
    });

    it("counts the submenu when deciding to stay open", () => {
      const menu = openAt();
      menu.hover(mainLine(1), 0);
      const pastMain = { x: Math.round(left) + 73 + 11, y: 100 + 15 + 31 };
      expect(menu.isNear(pastMain)).toBe(true);
      menu.close();
      expect(menu.isNear(pastMain)).toBe(false);
    });
  });
});

// records the alpha of each box drawn, with save and restore keeping a stack of alphas
class FakeContext {
  globalAlpha = 1;
  readonly boxAlphas: number[] = [];
  private readonly saved: number[] = [];

  fillRect(): void {
    this.boxAlphas.push(this.globalAlpha);
  }

  strokeRect(): void {
    this.boxAlphas.push(this.globalAlpha);
  }

  save(): void {
    this.saved.push(this.globalAlpha);
  }

  restore(): void {
    this.globalAlpha = this.saved.pop() ?? 1;
  }
}
