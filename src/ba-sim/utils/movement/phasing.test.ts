import { describe, expect, it } from "vitest";
import type { PlayerApi, Role, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { phaseWatch } from "./phasing";

// a defender on the tile with a healer teammate whose tile each tick comes from the list
function scene(defender: Tile, healerTiles: Tile[]): { api: PlayerApi; next: () => void } {
  let healer = healerTiles.shift()!;
  const players = (role: Role) => (role === "healer" ? [{ slot: 3, position: healer }] : []);
  const api = { me: { slot: 5, position: defender }, game: { players } } as unknown as PlayerApi;
  return { api, next: () => (healer = healerTiles.shift()!) };
}

describe("phase watch", () => {
  it("sees a teammate walking off the player's tile", () => {
    const { api, next } = scene(tile(38, 41), [tile(38, 41), tile(38, 42)]);
    const phased = phaseWatch(api);
    expect(phased()).toBe(false);
    next();
    expect(phased()).toBe(true);
  });

  it("sees a teammate running through the player's tile", () => {
    const { api, next } = scene(tile(38, 41), [tile(37, 40), tile(39, 42)]);
    const phased = phaseWatch(api);
    phased();
    next();
    expect(phased()).toBe(true);
  });

  it("ends once a teammate stands on the tile again", () => {
    const { api, next } = scene(tile(38, 41), [tile(38, 41), tile(38, 42), tile(38, 41)]);
    const phased = phaseWatch(api);
    phased();
    next();
    phased();
    next();
    expect(phased()).toBe(false);
  });

  it("ignores a teammate passing beside the tile", () => {
    const { api, next } = scene(tile(38, 41), [tile(36, 41), tile(36, 43)]);
    const phased = phaseWatch(api);
    phased();
    next();
    expect(phased()).toBe(false);
  });
});
