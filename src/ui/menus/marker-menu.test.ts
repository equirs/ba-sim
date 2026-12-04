import { describe, expect, it } from "vitest";
import { TileMarkers } from "../../markers/tile-markers";
import { tile } from "../../sim/tile";
import { markerEntries } from "./marker-menu";

const place = { region: 7509, tile: tile(1, 2), role: "healer", wave: 4 } as const;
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

  it("shows and toggles the tile's role and wave limits", () => {
    const markers = new TileMarkers(null);
    markers.toggle(place);
    const line = (start: string) =>
      markerEntries(markers, place, at)[0]?.submenu?.find((entry) => entry.action.startsWith(start));
    line("Per-role")?.select();
    line("Per-wave")?.select();
    expect(line("Per-role")?.action).toBe("Per-role: healer");
    expect(line("Per-wave")?.action).toBe("Per-wave: 4");
    line("Per-role")?.select();
    expect(line("Per-role")?.action).toBe("Per-role: off");
  });

  it("removes the marker through Unmark", () => {
    const markers = new TileMarkers(null);
    markers.toggle(place);
    markerEntries(markers, place, at)[0]?.submenu?.[0]?.select();
    expect(markers.markerAt(place)).toBeUndefined();
  });
});
