import { describe, expect, it } from "vitest";
import { tile } from "../sim/tile";
import { cssColor, scriptMarker, shownMarkers, TileMarkers } from "./tile-markers";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number {
    return this.values.size;
  }
  clear(): void {
    this.values.clear();
  }
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("TileMarkers", () => {
  it("toggles a marker and keeps it across page loads", () => {
    const storage = new MemoryStorage();
    new TileMarkers(storage).toggle(7509, tile(45, 35));
    const reloaded = new TileMarkers(storage);
    expect(reloaded.isMarked(7509, tile(45, 35))).toBe(true);
    expect(reloaded.isMarked(7508, tile(45, 35))).toBe(false);
    reloaded.toggle(7509, tile(45, 35));
    expect(new TileMarkers(storage).inRegion(7509)).toEqual([]);
  });

  it("imports RuneLite ground markers without duplicating marked tiles", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.toggle(7509, tile(36, 41));
    const runelite =
      '[{"regionId":7509,"regionX":36,"regionY":41,"z":0,"color":"#FFFF0000"},' +
      '{"regionId":7509,"regionX":45,"regionY":35,"z":0,"color":"#FF00FF00","label":"trap food"}]';
    expect(markers.import(runelite)).toBe(1);
    expect(markers.inRegion(7509)).toHaveLength(2);
    expect(JSON.parse(markers.export())[1]).toEqual(JSON.parse(runelite)[1]);
  });

  it("rejects JSON that isn't a list of markers", () => {
    const markers = new TileMarkers(new MemoryStorage());
    expect(() => markers.import('{"regionId":1}')).toThrow();
    expect(() => markers.import("not json")).toThrow();
  });

  it("works without storage", () => {
    const markers = new TileMarkers(null);
    markers.toggle(7509, tile(1, 1));
    expect(markers.isMarked(7509, tile(1, 1))).toBe(true);
  });
});

describe("cssColor", () => {
  it("reads RuneLite's alpha-first hex", () => {
    expect(cssColor("#80FF0000")).toBe(`rgba(255, 0, 0, ${128 / 255})`);
    expect(cssColor("bad")).toBe("#ffff00");
  });

  it("labels and colors a marked tile, and drops an emptied label", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.toggle(7509, tile(45, 35));
    markers.setLabel(7509, tile(45, 35), "trap food");
    markers.setColor(7509, tile(45, 35), "#FFFF0000");
    expect(markers.markerAt(7509, tile(45, 35))).toMatchObject({ label: "trap food", color: "#FFFF0000" });
    markers.setLabel(7509, tile(45, 35), "");
    expect(markers.markerAt(7509, tile(45, 35))).not.toHaveProperty("label");
  });

  it("draws a script's mark as an opaque marker", () => {
    expect(scriptMarker(7509, { tile: tile(1, 2), label: "", color: "#ff4d4d" })).toEqual({
      regionId: 7509,
      regionX: 1,
      regionY: 2,
      z: 0,
      color: "#FFFF4D4D",
    });
  });

  it("shows a script's mark in place of your marker on the same tile, and yours elsewhere", () => {
    const yours = [
      { regionId: 7509, regionX: 1, regionY: 2, z: 0, color: "#FFFFFF00", label: "mine" },
      { regionId: 7509, regionX: 3, regionY: 4, z: 0, color: "#FFFFFF00" },
    ];
    const script = scriptMarker(7509, { tile: tile(1, 2), label: "script", color: "#ff4d4d" });
    expect(shownMarkers(yours, [script])).toEqual([yours[1], script]);
    expect(shownMarkers(yours, [])).toEqual(yours);
  });
});
