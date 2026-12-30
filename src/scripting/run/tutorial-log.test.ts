import { describe, expect, it } from "vitest";
import { tile } from "../../sim/tile";
import type { UseOn } from "../../sim/commands/commands";
import { shownSpans, shownTutorial, tutorialAt } from "./tutorial-log";

const SLIDE = { title: "Opening", body: "Stock up." };
const show = (tick: number, options: unknown = {}, slide: unknown = SLIDE) =>
  shownTutorial(tick, slide, options, (target) => target as UseOn);

describe("script tutorials", () => {
  it("shows a tutorial for its ticks, three by default", () => {
    const spans = shownSpans([show(2), show(6, { ticks: 1 })], null);
    const shownFrom = [1, 2, 4, 5, 6, 7].map((tick) => tutorialAt(spans, tick)?.from ?? null);
    expect(shownFrom).toEqual([null, 2, 2, null, 6, null]);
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

  it("keeps a slide's tip", () => {
    expect(show(1, {}, { ...SLIDE, tip: "Drink up." }).slide).toEqual({ ...SLIDE, tip: "Drink up." });
  });

  it("anchors a tutorial at the top by default", () => {
    expect([show(1), show(1, { anchor: "bottom-left" })].map(({ anchor }) => anchor)).toEqual(["top", "bottom-left"]);
  });

  it("takes options from the slide, and the call's over them", () => {
    const slide = { ...SLIDE, ticks: 5, anchor: "left" };
    expect(show(1, undefined, slide)).toMatchObject({ to: 6, anchor: "left" });
    expect(show(1, { ticks: 2 }, slide)).toMatchObject({ slide: SLIDE, to: 3, anchor: "left" });
  });

  it("defaults a point's label and color", () => {
    const { points } = show(1, { points: [{ at: { kind: "tile", tile: tile(3, 4) }, color: "red" }] });
    expect(points).toEqual([{ at: { kind: "tile", tile: tile(3, 4) }, label: "", color: "#ffff00" }]);
  });

  it("refuses what a sandboxed script can't show", () => {
    expect(() => show(1, {}, { title: "No body" })).toThrow(/title and a body/);
    expect(() => show(1, {}, { ...SLIDE, tip: 5 })).toThrow(/tip has to be text/);
    expect(() => show(1, { ticks: 0 })).toThrow(/1 tick or more/);
    expect(() => show(1, { anchor: "here" })).toThrow(/can't be anchored/);
    expect(() => show(1, { los: "here" })).toThrow(/not a tile/);
    expect(() => show(1, { points: [{ at: { kind: "runner" } }] })).toThrow(/can't point at/);
    expect(() => show(1, { points: [{ at: { kind: "item", item: "constructor" } }] })).toThrow(/can't point at/);
  });
});
