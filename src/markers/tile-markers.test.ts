import { describe, expect, it } from "vitest";
import { tile } from "../sim/tile";
import { alphaOf, argbOf, cssColor, opaqueColor } from "./marker-color";
import { MemoryStorage } from "./memory-storage";
import { scriptMarker, shownMarkers, TileMarkers, type MarkerPlace } from "./tile-markers";

const scope = { role: "defender", wave: 3, preset: null } as const;
const place = (x = 45, y = 35, region = 7509): MarkerPlace => ({ region, tile: tile(x, y), ...scope });

describe("TileMarkers", () => {
  it("toggles a marker and keeps it across page loads", () => {
    const storage = new MemoryStorage();
    new TileMarkers(storage).toggle(place());
    const reloaded = new TileMarkers(storage);
    expect(reloaded.markerAt(place())).toBeDefined();
    expect(reloaded.markerAt(place(45, 35, 7508))).toBeUndefined();
    reloaded.toggle(place());
    expect(new TileMarkers(storage).shownIn(7509, scope)).toEqual([]);
  });

  it("imports RuneLite ground markers without duplicating marked tiles", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.toggle(place(36, 41));
    const runelite =
      '[{"regionId":7509,"regionX":36,"regionY":41,"z":0,"color":"#FFFF0000"},' +
      '{"regionId":7509,"regionX":45,"regionY":35,"z":0,"color":"#FF00FF00","label":"trap food"}]';
    expect(markers.import(runelite)).toBe(1);
    expect(markers.shownIn(7509, scope)).toHaveLength(2);
    expect(JSON.parse(markers.export())[1]).toEqual(JSON.parse(runelite)[1]);
  });

  it("imports markers for other roles and waves on a marked tile", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.toggle(place());
    const healer =
      '[{"regionId":7509,"regionX":45,"regionY":35,"z":0,"color":"#FFFF0000","roles":["healer"],"waves":[2]}]';
    expect(markers.import(healer)).toBe(1);
    expect(markers.import(healer)).toBe(0);
    expect(markers.shownIn(7509, { ...scope, role: "healer", wave: 2 })[0]?.color).toBe("#FFFF0000");
    expect(markers.shownIn(7509, scope)[0]?.color).toBe("#FFFFFF00");
  });

  it("rejects JSON that isn't a list of markers", () => {
    const markers = new TileMarkers(new MemoryStorage());
    expect(() => markers.import('{"regionId":1}')).toThrow();
    expect(() => markers.import("not json")).toThrow();
    expect(() =>
      markers.import('[{"regionId":1,"regionX":1,"regionY":1,"z":0,"color":"#FFFFFF00","roles":["bard"]}]'),
    ).toThrow();
  });

  it("works without storage", () => {
    const markers = new TileMarkers(null);
    markers.toggle(place(1, 1));
    expect(markers.markerAt(place(1, 1))).toBeDefined();
  });

  it("labels and colors a marked tile, and drops an emptied label", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.toggle(place());
    markers.setLabel(place(), "trap food");
    markers.setColor(place(), "#FFFF0000");
    expect(markers.markerAt(place())).toMatchObject({ label: "trap food", color: "#FFFF0000" });
    markers.setLabel(place(), "");
    expect(markers.markerAt(place())).not.toHaveProperty("label");
  });

  it("marks new tiles in the last color picked, across page loads", () => {
    const storage = new MemoryStorage();
    const markers = new TileMarkers(storage);
    markers.toggle(place());
    markers.setColor(place(), "#80FF0000");
    markers.toggle(place(1, 1));
    expect(markers.markerAt(place(1, 1))?.color).toBe("#80FF0000");
    expect(new TileMarkers(storage).defaults.color).toBe("#80FF0000");
  });

  it("reports changes to the defaults", () => {
    const markers = new TileMarkers(null);
    let reports = 0;
    markers.onDefaultsChange(() => reports++);
    markers.setDefaults({ perWave: true });
    expect(reports).toBe(1);
  });

  it("limits a marker to roles and waves, even ones out of play, and lifts each limit", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.toggle(place());
    let marker = markers.setLimits(markers.markerAt(place())!, { waves: [4, 5] });
    expect(markers.markerAt(place())).toBeUndefined();
    marker = markers.setLimits(marker, { roles: ["healer", "defender"] });
    expect(markers.all).toEqual([marker]);
    expect(markers.shownIn(7509, { ...scope, role: "healer", wave: 5 })).toEqual([marker]);
    expect(markers.shownIn(7509, { ...scope, role: "attacker", wave: 5 })).toEqual([]);
    markers.setLimits(markers.setLimits(marker, { waves: undefined }), { roles: undefined });
    expect(markers.markerAt(place())).not.toHaveProperty("roles");
    expect(markers.markerAt(place())).not.toHaveProperty("waves");
  });

  it("shows a preset's markers only with it, and lifts the limit", () => {
    const markers = new TileMarkers(new MemoryStorage());
    const eggless = { ...place(), preset: "3:Eggless" };
    const earlies = { ...place(), preset: "3:Earlies" };
    markers.toggle(eggless);
    expect(markers.markerAt(earlies)).toBeDefined();
    markers.togglePerPreset(eggless);
    expect(markers.markerAt(eggless)).toMatchObject({ preset: "3:Eggless" });
    expect(markers.markerAt(earlies)).toBeUndefined();
    expect(markers.markerAt(place())).toBeUndefined();
    markers.togglePerPreset(eggless);
    expect(markers.markerAt(place())).not.toHaveProperty("preset");
  });

  it("limits new markers to the preset only while one is picked", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.setDefaults({ perPreset: true });
    markers.toggle({ ...place(), preset: "3:Eggless" });
    markers.toggle(place(1, 1));
    expect(markers.all.map((marker) => marker.preset)).toEqual(["3:Eggless", undefined]);
  });

  it("limits new markers per the defaults", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.setDefaults({ perRole: true, perWave: true });
    markers.toggle(place());
    expect(markers.markerAt(place())).toMatchObject({ roles: ["defender"], waves: [3] });
  });

  it("keeps a separate marker per role on one tile", () => {
    const markers = new TileMarkers(new MemoryStorage());
    const healer = { ...place(), role: "healer" } as const;
    markers.setDefaults({ perRole: true });
    markers.toggle(place());
    markers.toggle(healer);
    markers.setLabel(healer, "healer spot");
    expect(markers.markerAt(place())).not.toHaveProperty("label");
    markers.toggle(healer);
    expect(markers.markerAt(healer)).toBeUndefined();
    expect(markers.markerAt(place())).toBeDefined();
  });

  it("shows the newest marker where several apply", () => {
    const markers = new TileMarkers(new MemoryStorage());
    markers.toggle(place());
    markers.import('[{"regionId":7509,"regionX":45,"regionY":35,"z":0,"color":"#FF00FF00","roles":["defender"]}]');
    expect(markers.shownIn(7509, scope).map((marker) => marker.color)).toEqual(["#FF00FF00"]);
    markers.toggle(place());
    expect(markers.shownIn(7509, scope).map((marker) => marker.color)).toEqual(["#FFFFFF00"]);
  });
});

describe("marker colors", () => {
  it("reads RuneLite's alpha-first hex", () => {
    expect(cssColor("#80FF0000")).toBe(`rgba(255, 0, 0, ${128 / 255})`);
    expect(cssColor("bad")).toBe("#ffff00");
    expect(opaqueColor("#80FF0000")).toBe("#FF0000");
    expect(alphaOf("#80FF0000")).toBe(128);
  });

  it("writes RuneLite's alpha-first hex", () => {
    expect(argbOf("#ff0000", 128)).toBe("#80FF0000");
    expect(argbOf("#00ff00", 5)).toBe("#0500FF00");
  });
});

describe("shownMarkers", () => {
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
