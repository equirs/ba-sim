import { describe, expect, it } from "vitest";
import { TileMarkers, type MarkerPlace } from "../../markers/tile-markers";
import { tile } from "../../sim/tile";
import { markerEntries } from "./marker-menu";

const place = { region: 7509, tile: tile(1, 2), role: "healer", wave: 4, preset: null } as const;
const at = { x: 0, y: 0 };

describe("markerEntries", () => {
  it("offers only Mark on an unmarked tile", () => {
    const entries = markerEntries(new TileMarkers(null), place, at);
    expect(entries.map((entry) => entry.action)).toEqual(["Mark"]);
    expect(entries[0]?.target?.name).toBe("Tile");
    expect(entries[0]?.submenu).toBeUndefined();
  });

  it("lists a marked tile's options in a submenu", () => {
    const markers = new TileMarkers(null);
    markers.toggle(place);
    const [parent, ...rest] = markerEntries(markers, place, at);
    expect(rest).toEqual([]);
    expect(parent?.submenu?.map((entry) => entry.action)).toEqual([
      "Unmark",
      "Label",
      "Color",
      "Per-role: off",
      "Per-wave: off",
    ]);
  });

  it("shows the tile's role and wave limits, without the wave's in a preset", () => {
    const markers = new TileMarkers(null);
    const inPreset = { ...place, preset: "4:Standard" };
    markers.toggle(place);
    markers.setLimits(markers.markerAt(place)!, { roles: ["defender", "healer"], waves: [3, 4] });
    const actions = () => markerEntries(markers, inPreset, at)[0]?.submenu?.map((entry) => entry.action);
    expect(actions()).toContain("Per-role: defender, healer");
    expect(actions()).toContain("Per-wave: 3, 4");
    markers.togglePerPreset(inPreset);
    expect(actions()?.filter((action) => action.startsWith("Per-wave"))).toEqual([]);
  });

  it("offers the preset limit only while a preset is picked", () => {
    const markers = new TileMarkers(null);
    const inPreset = { ...place, preset: "4:Standard" };
    markers.toggle(place);
    const line = (from: MarkerPlace) =>
      markerEntries(markers, from, at)[0]?.submenu?.find((entry) => entry.action.startsWith("Per-preset"));
    expect(line(place)).toBeUndefined();
    expect(line(inPreset)?.action).toBe("Per-preset: off");
    line(inPreset)?.select();
    expect(line(inPreset)?.action).toBe("Per-preset: Standard");
  });

  it("removes the marker through Unmark", () => {
    const markers = new TileMarkers(null);
    markers.toggle(place);
    markerEntries(markers, place, at)[0]?.submenu?.[0]?.select();
    expect(markers.markerAt(place)).toBeUndefined();
  });
});
