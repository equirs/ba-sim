import { describe, expect, it } from "vitest";
import { tile } from "../../sim/tile";
import type { UseOn } from "../../sim/commands/commands";
import { shownSpans, shownTutorial, tutorialAt } from "./tutorial-log";

const SLIDE = { title: "Opening", body: "Stock up." };
const show = (tick: number, options: unknown = {}, slide: unknown = SLIDE) =>
  shownTutorial(tick, slide, options, (target) => target as UseOn);

describe("script tutorials", () => {
  it("shows a tutorial for its ticks, one by default", () => {
    const spans = shownSpans([show(2), show(5, { ticks: 3 })], null);
    expect([1, 2, 3, 5, 7, 8].map((tick) => tutorialAt(spans, tick)?.from ?? null)).toEqual([
      null,
      2,
      null,
      5,
      5,
      null,
    ]);
  });

  it("starts a tutorial shown before the wave on tick 1", () => {
    expect(show(0, { ticks: 3 })).toMatchObject({ from: 1, to: 4 });
  });

  it("cuts a tutorial short where another starts or the script is stopped", () => {
    const spans = shownSpans([show(2, { ticks: 9 }), show(4, { ticks: 9 }), show(20)], 6);
    expect(spans.map(({ from, to }) => [from, to])).toEqual([
      [2, 4],
      [4, 6],
    ]);
  });

  it("keeps only the later of two tutorials on one tick", () => {
    const later = { title: "Later", body: "" };
    expect(shownSpans([show(3), show(3, {}, later)], null).map(({ slide }) => slide.title)).toEqual(["Later"]);
  });

  it("defaults a point's label and color", () => {
    const { points } = show(1, { points: [{ at: { kind: "tile", tile: tile(3, 4) }, color: "red" }] });
    expect(points).toEqual([{ at: { kind: "tile", tile: tile(3, 4) }, label: "", color: "#ffff00" }]);
  });

  it("refuses what a sandboxed script can't show", () => {
    expect(() => show(1, {}, { title: "No body" })).toThrow(/title and a body/);
    expect(() => show(1, { ticks: 0 })).toThrow(/1 tick or more/);
    expect(() => show(1, { los: "here" })).toThrow(/not a tile/);
    expect(() => show(1, { points: [{ at: { kind: "runner" } }] })).toThrow(/can't point at/);
    expect(() => show(1, { points: [{ at: { kind: "item", item: "constructor" } }] })).toThrow(/can't point at/);
  });
});
