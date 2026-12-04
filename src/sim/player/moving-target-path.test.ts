import { describe, expect, it, vi } from "vitest";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";

// a healer player clicking food on an idle healer that walks to its destination
function clickFood(from: Tile, healerAt: Tile, healerTo: Tile) {
  const { game } = testGame();
  const input = new InputQueue();
  const player = game.addPlayer(from, "healer", input);
  player.inventory.add("poisoned-meat");
  game.poisonCall = "poisoned-meat";
  game.healers.spawnIfRoom(game);
  const healer = game.healers.list[0]!;
  healer.position = healerAt;
  healer.previousPosition = healerAt;
  healer.lastSprayed = "player";
  healer.nextSearchOn = Number.POSITIVE_INFINITY;
  healer.destination = healerTo;
  vi.spyOn(game.healerRng, "nextInt").mockReturnValue(1);
  input.push({ type: "interact", target: { kind: "healer", id: healer.id, food: "poisoned-meat" } });
  return { game, player, healer };
}

describe("a click on a moving healer", () => {
  it("keeps a path with a turn going to where the healer was, ending on its far side", () => {
    const { game, player, healer } = clickFood(tile(30, 20), tile(31, 29), tile(31, 27));
    game.tick();
    expect(player.destination).toEqual(tile(31, 28));
    while (player.inventory.count("poisoned-meat") === 1) {
      game.tick();
    }
    expect(healer.position).toEqual(tile(31, 27));
    expect(player.position).toEqual(tile(31, 28));
  });

  it("re-aims a path of one waypoint at the healer's new tile on the click's tick", () => {
    const { game, player, healer } = clickFood(tile(30, 25), tile(30, 29), tile(33, 29));
    game.tick();
    expect(healer.position).toEqual(tile(31, 29));
    expect(player.destination).toEqual(tile(31, 28));
  });
});
