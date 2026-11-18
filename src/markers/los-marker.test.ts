import { describe, expect, it } from "vitest";
import { SIGHT_FULL } from "../sim/map/flags";
import { mapFromRows } from "../sim/map/test-map";
import { tile } from "../sim/tile";
import { LosMarker } from "./los-marker";
import { MemoryStorage } from "./memory-storage";

const MAP = mapFromRows(["....", "....", "....", "...."], [{ x: 1, y: 0, flags: SIGHT_FULL }]);

describe("LosMarker", () => {
  it("keeps one marked tile per region across page loads", () => {
    const storage = new MemoryStorage();
    const marker = new LosMarker(storage);
    marker.toggle(7509, tile(1, 1));
    marker.toggle(7509, tile(2, 2));
    const reloaded = new LosMarker(storage);
    expect(reloaded.isMarked(7509, tile(1, 1))).toBe(false);
    expect(reloaded.isMarked(7509, tile(2, 2))).toBe(true);
  });

  it("keeps a mark in each region apart", () => {
    const storage = new MemoryStorage();
    const marker = new LosMarker(storage);
    marker.toggle(7509, tile(1, 1));
    marker.toggle(7508, tile(2, 2));
    const reloaded = new LosMarker(storage);
    expect(reloaded.isMarked(7509, tile(1, 1))).toBe(true);
    expect(reloaded.isMarked(7508, tile(2, 2))).toBe(true);
    expect(reloaded.sightLines(MAP, 7509)?.origin).toEqual(tile(1, 1));
    expect(reloaded.sightLines(MAP, 7508)?.origin).toEqual(tile(2, 2));
  });

  it("reads a mark saved before marks were per region", () => {
    const storage = new MemoryStorage();
    storage.setItem("ba-sim.los-marker", JSON.stringify({ regionId: 7509, regionX: 1, regionY: 1 }));
    expect(new LosMarker(storage).isMarked(7509, tile(1, 1))).toBe(true);
  });

  it("unmarks the marked tile", () => {
    const storage = new MemoryStorage();
    new LosMarker(storage).toggle(7509, tile(1, 1));
    new LosMarker(storage).toggle(7509, tile(1, 1));
    expect(new LosMarker(storage).sightLines(MAP, 7509)).toBeNull();
  });

  it("shows sight lines only in the marked tile's region", () => {
    const marker = new LosMarker(null);
    marker.toggle(7509, tile(0, 0));
    expect(marker.sightLines(MAP, 7508)).toBeNull();
    const visible = marker.sightLines(MAP, 7509)?.visible ?? [];
    expect(visible).toContainEqual(tile(0, 3));
    expect(visible).not.toContainEqual(tile(3, 0));
  });
});
