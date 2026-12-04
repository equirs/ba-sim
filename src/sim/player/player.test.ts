import { describe, expect, it } from "vitest";
import { mapFromRows } from "../map/test-map";
import { Player } from "./player";
import { tile } from "../tile";

describe("Player", () => {
  const map = mapFromRows(Array.from({ length: 8 }, () => "........"));

  function tickPlayer(player: Player): void {
    player.beginTick();
    player.move(map);
  }

  it("runs two tiles per tick", () => {
    const player = new Player(tile(0, 0));
    player.walkTo(map, tile(5, 0));
    tickPlayer(player);
    expect(player.position).toEqual(tile(2, 0));
    expect(player.stepsThisTick).toEqual([tile(1, 0), tile(2, 0)]);
  });

  it("walks one tile per tick", () => {
    const player = new Player(tile(0, 0));
    player.running = false;
    player.walkTo(map, tile(5, 0));
    tickPlayer(player);
    expect(player.position).toEqual(tile(1, 0));
  });

  it("takes a single step when one tile is left while running", () => {
    const player = new Player(tile(0, 0));
    player.walkTo(map, tile(3, 0));
    tickPlayer(player);
    tickPlayer(player);
    expect(player.position).toEqual(tile(3, 0));
    expect(player.stepsThisTick).toEqual([tile(3, 0)]);
    expect(player.destination).toBeNull();
  });

  it("follows checkpoints around a turn", () => {
    const player = new Player(tile(0, 0));
    player.walkTo(map, tile(4, 2));
    tickPlayer(player);
    tickPlayer(player);
    expect(player.position).toEqual(tile(4, 2));
  });

  it("remembers the tile it started the tick on", () => {
    const player = new Player(tile(0, 0));
    player.walkTo(map, tile(4, 0));
    tickPlayer(player);
    expect(player.previousPosition).toEqual(tile(0, 0));
  });
});
