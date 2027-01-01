import { describe, expect, it } from "vitest";
import type { PlayerApi, Role, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { NORTH_WEST_OF_TRAP } from "../../tiles";
import { onDefendersTile, phaseWatch } from "./phasing";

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

describe("the north-west trap food tile", () => {
  // a player on the defender's tile, with a runner somewhere
  const sharedWith = (runner: Tile, ticksStandingStill: number) =>
    ({
      me: { position: NORTH_WEST_OF_TRAP },
      game: {
        players: () => [{ position: NORTH_WEST_OF_TRAP }],
        runners: [{ dying: false, position: runner, ticksStandingStill }],
      },
    }) as unknown as PlayerApi;

  it("is the defender's while a runner waits beside it", () => {
    expect(onDefendersTile(sharedWith(tile(44, 36), 5))).toBe(true);
    expect(onDefendersTile(sharedWith(tile(44, 36), 0))).toBe(false);
    expect(onDefendersTile(sharedWith(tile(44, 38), 5))).toBe(false);
  });
});
