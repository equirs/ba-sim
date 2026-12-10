import { describe, expect, it } from "vitest";
import type { PlayerApi, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { lastFreshSpawnClick, leaveForFreshSpawn, soonest } from "../penance/spawn-timing";

function playerAt(position: Tile, healers: { id: number; position: Tile }[] = []): PlayerApi {
  const healer = (id: number) => healers.find((other) => other.id === id);
  return { me: { position }, game: { healers, healer, healerSpawn: tile(42, 45) } } as unknown as PlayerApi;
}

describe("fresh spawn timing", () => {
  it("lands the last click on the fifth tick from the spawn", () => {
    expect(lastFreshSpawnClick(18.0)).toBeCloseTo(19.8);
  });

  it("leaves a spare tick for a player beside the healer", () => {
    const player = playerAt(tile(42, 44), [{ id: 3, position: tile(42, 45) }]);
    expect(leaveForFreshSpawn(player, 3, 18.0)).toBeCloseTo(19.2);
  });

  it("allows for running to the spawn tile before the healer appears", () => {
    expect(leaveForFreshSpawn(playerAt(tile(47, 39)), 3, 18.0)).toBeCloseTo(17.4);
  });

  it("keeps the earliest time it has seen", () => {
    const times = [17.4, 18.6, 16.8];
    const time = soonest(() => times.shift()!);
    expect([time(), time(), time()]).toEqual([17.4, 17.4, 16.8]);
  });
});
