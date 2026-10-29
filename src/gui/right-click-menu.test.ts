import { describe, expect, it } from "vitest";
import { BitmapFont } from "./bitmap-font";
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

  it("stays open while the pointer is within 10 pixels of it", () => {
    const menu = new RightClickMenu(font);
    menu.open([walk], { x: 400, y: 100 }, view);
    expect(menu.isNear({ x: 400, y: 100 + 52 + 10 })).toBe(true);
    expect(menu.isNear({ x: 400, y: 100 + 52 + 11 })).toBe(false);
  });
});
