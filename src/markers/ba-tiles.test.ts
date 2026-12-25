import { describe, expect, it } from "vitest";
import { preset } from "../strategies/catalog";
import { importedMarkers, matchingPreset, readBaTiles, toBaTiles, type PresetMatch } from "./ba-tiles";
import { TileMarkers, type TileMarker } from "./tile-markers";

const YELLOW = "#FFFFFF00";
const TILE = { regionId: 7509, regionX: 30, regionY: 28, z: 0 };
const ALL_WAVES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ALL_ROLES = ["a", "c", "d", "h"];
const STACK = { id: "p1", name: "Stack", wave: 3, role: "d" };

// reads the value, with the match for each preset that isn't one of the sim's
function read(value: unknown, match?: PresetMatch): TileMarker[] {
  const imported = readBaTiles(JSON.stringify(value), YELLOW);
  return importedMarkers(imported, (each) => matchingPreset(each) ?? match);
}

describe("toBaTiles", () => {
  it("writes waves and role codes, in full for a marker without limits", () => {
    const markers: TileMarker[] = [
      { ...TILE, color: "#FFFF0000", label: "A", waves: [3], roles: ["healer", "defender"] },
      { ...TILE, regionX: 31, color: YELLOW },
    ];
    expect(JSON.parse(toBaTiles(markers))).toEqual([
      { ...TILE, color: "#FFFF0000", label: "A", waves: [3], roles: ["d", "h"] },
      { ...TILE, regionX: 31, color: YELLOW, waves: ALL_WAVES, roles: ALL_ROLES },
    ]);
  });

  it("writes a preset for each role of a preset's marker", () => {
    const markers: TileMarker[] = [{ ...TILE, color: YELLOW, roles: ["defender", "healer"], preset: "7:X" }];
    const tile = { ...TILE, color: YELLOW, waves: [7] };
    expect(JSON.parse(toBaTiles(markers))).toEqual({
      tiles: [
        { ...tile, roles: ["d"], presetId: "ba-sim-7:X-d" },
        { ...tile, roles: ["h"], presetId: "ba-sim-7:X-h" },
      ],
      presets: [
        { id: "ba-sim-7:X-d", name: "X", wave: 7, role: "d" },
        { id: "ba-sim-7:X-h", name: "X", wave: 7, role: "h" },
      ],
    });
  });

  it("leaves out markers of a preset that's gone", () => {
    expect(toBaTiles([{ ...TILE, color: YELLOW, preset: "7:Gone" }])).toBe("[]");
  });
});

describe("readBaTiles", () => {
  it("reads back what it wrote, and adds none of it again", () => {
    const markers: TileMarker[] = [
      { ...TILE, color: "#80FF0000", label: "A", waves: [3, 4], roles: ["defender"] },
      { ...TILE, regionId: 7508, color: YELLOW },
      { ...TILE, color: YELLOW, preset: "7:X" },
      { ...TILE, color: YELLOW, roles: ["healer"], preset: "7:Reg" },
    ];
    const again = read(JSON.parse(toBaTiles(markers)));
    expect(again).toEqual(markers);
    const held = new TileMarkers(null);
    held.add([{ ...TILE, color: YELLOW, waves: [7], preset: "7:X" }]);
    expect(held.add(again)).toBe(3);
  });

  it("lifts the limits of tiles without lists, and colors those without a color", () => {
    expect(read([{ ...TILE, color: null, label: null, waves: null }])).toEqual([{ ...TILE, color: YELLOW }]);
  });

  it("matches a preset by wave and name, even after a rename in BA Tiles", () => {
    const imported = { id: "p1", name: " eggless", wave: 3, role: "defender", markers: [] } as const;
    expect(matchingPreset(imported)).toBe(preset("Eggless", 3));
    expect(matchingPreset({ ...imported, wave: 5 })).toBeUndefined();
    expect(matchingPreset({ ...imported, id: "ba-sim-3:Eggless-d", name: "Mine" })).toBe(preset("Eggless", 3));
  });

  it("limits an unknown preset's tiles to its match, or its wave, or skips them", () => {
    const tile = { ...TILE, color: YELLOW, waves: [3], roles: ["d"] };
    const value = {
      tiles: [
        { ...tile, presetId: "p1" },
        { ...tile, regionX: 31, presetId: "gone" },
      ],
      presets: [STACK, { ...STACK, id: "empty" }],
    };
    const marker = { ...TILE, color: YELLOW, roles: ["defender"] };
    expect(readBaTiles(JSON.stringify(value), YELLOW).presets.map(({ id }) => id)).toEqual(["p1"]);
    expect(read(value, preset("Earlies", 3))).toEqual([{ ...marker, preset: "3:Earlies" }]);
    expect(read(value, "any")).toEqual([{ ...marker, waves: [3] }]);
    expect(read(value, "skip")).toEqual([]);
  });

  it("reads both arenas and the presets from a backup", () => {
    const entries = {
      region_7508: JSON.stringify([{ ...TILE, regionId: 7508, color: YELLOW, presetId: "p1" }]),
      region_7509: JSON.stringify([{ ...TILE, color: YELLOW, waves: [2], roles: ["h"] }]),
      presets: JSON.stringify([{ id: "p1", name: "Queen", wave: 10, role: "c" }]),
      markerColor: "-256",
    };
    expect(read({ baTilesBackup: 1, entries }, "any")).toEqual([
      { ...TILE, color: YELLOW, waves: [2], roles: ["healer"] },
      { ...TILE, regionId: 7508, color: YELLOW, waves: [10], roles: ["collector"] },
    ]);
  });

  it("rejects anything else", () => {
    for (const value of ["hello", null, 3, {}, [null], [{ regionId: 7509 }], [{ ...TILE, roles: ["x"] }]]) {
      expect(() => read(value), JSON.stringify(value)).toThrow();
    }
    expect(() => readBaTiles("not json", YELLOW)).toThrow();
  });
});
