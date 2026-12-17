import { describe, expect, it } from "vitest";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { markedDrawing, type ObjectMarkerSettings } from "./marked-shapes";
import { MemoryStorage } from "./memory-storage";
import { ObjectMarkers } from "./object-markers";

const REGION = 7509;
const HORN = { kind: "object", id: 20247, name: "Horn of glory", tile: tile(40, 30), width: 2, height: 1 } as const;
const TRAP = { kind: "trap", trap: "west" } as const;
const YELLOW = "#FFFFFF00";
const colors = { borderColor: YELLOW, fillColor: null };
const settings: ObjectMarkerSettings = {
  styles: ["hull"],
  markerColor: "#FF00FF00",
  fillColor: null,
  borderWidth: 3,
  outlineFeather: 2,
};

describe("ObjectMarkers", () => {
  it("marks an object in its region and keeps it across page loads", () => {
    const storage = new MemoryStorage();
    new ObjectMarkers(storage).toggle(REGION, HORN, "Horn of glory", colors);
    const reloaded = new ObjectMarkers(storage);
    expect(reloaded.markOf(REGION, { ...HORN })?.borderColor).toBe(YELLOW);
    expect(reloaded.markOf(REGION + 1, HORN)).toBeUndefined();
    reloaded.toggle(REGION, HORN, "Horn of glory", colors);
    expect(new ObjectMarkers(storage).marksIn(REGION)).toEqual([]);
  });

  it("toggles styles, and lists the colors in use once each", () => {
    const marks = new ObjectMarkers(null);
    marks.toggle(REGION, HORN, "Horn of glory", colors);
    marks.toggle(REGION, TRAP, "Trap", colors);
    marks.toggleStyle(REGION, HORN, "tile");
    marks.toggleStyle(REGION, HORN, "outline");
    marks.toggleStyle(REGION, HORN, "tile");
    expect(marks.markOf(REGION, HORN)?.styles).toEqual(["outline"]);
    expect(marks.usedColors(REGION, "borderColor")).toEqual([YELLOW]);
    expect(marks.usedColors(REGION, "fillColor")).toEqual([]);
  });

  it("drops corrupt saved marks", () => {
    const storage = new MemoryStorage();
    storage.setItem("ba-sim.object-markers", '[{"region":1,"object":{"kind":"runner","id":1}},"x"]');
    expect(new ObjectMarkers(storage).marksIn(1)).toEqual([]);
  });
});

describe("markedDrawing", () => {
  it("draws the settings' styles in the marker color, with RuneLite's default fills", () => {
    const { game } = testGame();
    const marks = new ObjectMarkers(null);
    marks.toggle(game.region, HORN, "Horn of glory", { borderColor: null, fillColor: null });
    const [hull] = markedDrawing(marks.marksIn(game.region), settings, game).shapes;
    expect(hull).toMatchObject({ style: "hull", width: 3, border: { r: 0, g: 255, b: 0, a: 255 } });
    expect(hull?.fill).toEqual({ r: 0, g: 0, b: 0, a: 50 });
    expect(hull?.footprint).toEqual({ tile: HORN.tile, width: 2, height: 1 });
  });

  it("draws a mark's own styles, with fills from its border and the tile border at most 2", () => {
    const { game } = testGame();
    const marks = new ObjectMarkers(null);
    marks.toggle(game.region, TRAP, "Trap", colors);
    (["outline", "clickbox", "tile"] as const).forEach((style) => marks.toggleStyle(game.region, TRAP, style));
    const { shapes, outlines } = markedDrawing(marks.marksIn(game.region), settings, game);
    expect(shapes.map(({ style, width }) => [style, width])).toEqual([
      ["clickbox", 3],
      ["tile", 2],
    ]);
    expect(shapes[0]?.fill).toEqual({ r: 255, g: 255, b: 0, a: 21 });
    expect(outlines).toEqual([{ target: TRAP, color: { r: 255, g: 255, b: 0, a: 255 }, width: 3, feather: 2 }]);
  });
});
