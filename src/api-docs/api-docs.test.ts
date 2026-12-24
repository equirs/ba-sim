import { describe, expect, it } from "vitest";
import { tile } from "../sim/tile";
import { ARENA_WAVES, arenaImage } from "./arena-image";
import { placeLabels } from "./label-rows";
import { categoryMap } from "./tile-maps";
import { valueText } from "./value-text";

describe("valueText", () => {
  it.each([
    [tile(21, 31), "tile(21, 31)"],
    [{ start: tile(21, 31), turnX: 26 }, "{ start: tile(21, 31), turnX: 26 }"],
    [{ "red-egg": tile(1, 1) }, '{ "red-egg": tile(1, 1) }'],
    [[1, "a", true], '[1, "a", true]'],
  ])("writes %o as a script would", (value, text) => {
    expect(valueText(value)).toBe(text);
  });

  it("has no text for functions and long values", () => {
    expect(valueText({ run: () => {} })).toBeNull();
    expect(valueText(Array.from({ length: 60 }, (_, i) => i))).toBeNull();
  });
});

describe("placeLabels", () => {
  const box = { height: 100, rowHeight: 10 };

  it("keeps labels at their tiles when they fit", () => {
    expect(placeLabels([20, 50], box)).toEqual([20, 50]);
  });

  it("spreads labels of close tiles, inside the map", () => {
    expect(placeLabels([20, 20, 22], box)).toEqual([20, 30, 40]);
    expect(placeLabels([98, 99], box)).toEqual([85, 95]);
  });
});

describe("tile maps", () => {
  it("label each tile with its coordinates and link to its page", () => {
    const map = categoryMap([{ name: "EAST_TRAP", at: tile(45, 34), url: "trap.html" }], "arena.svg");
    expect(map).toContain('<a href="trap.html">');
    expect(map).toContain("EAST_TRAP (45, 34)");
    // a blank line would end the HTML in the page's markdown
    expect(map).not.toContain("\n\n");
  });

  it.each(ARENA_WAVES)("draw the arena of wave %i without broken coordinates", (wave) => {
    expect(arenaImage(wave)).not.toMatch(/NaN|undefined/);
  });
});
