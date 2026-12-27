import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { GroundItems } from "./ground-items";
import { GameView } from "../../scripting/views/game-view";
import type { Player } from "../player/player";
import { testGame } from "../test-game";
import { tile } from "../tile";

describe("GroundItems", () => {
  it("lists a tile's items newest first", () => {
    const ground = new GroundItems();
    ground.add({ kind: "tofu", tile: tile(3, 3), good: true });
    ground.add({ kind: "worms", tile: tile(3, 3), good: false });
    expect(ground.at(tile(3, 3)).map((item) => item.kind)).toEqual(["worms", "tofu"]);
  });

  it("keeps each 8x8 zone separate", () => {
    const ground = new GroundItems();
    ground.add({ kind: "tofu", tile: tile(7, 7), good: true });
    ground.add({ kind: "tofu", tile: tile(8, 7), good: true });
    expect(ground.inZoneOf(tile(0, 0))).toHaveLength(1);
    expect(ground.inZoneOf(tile(15, 0))).toHaveLength(1);
  });

  it("takes the oldest item of a kind, leaving the newest that runners target", () => {
    const ground = new GroundItems();
    ground.add({ kind: "tofu", tile: tile(3, 3), good: false });
    ground.add({ kind: "worms", tile: tile(3, 3), good: true });
    ground.add({ kind: "tofu", tile: tile(3, 3), good: true });
    expect(ground.takeOldest(tile(3, 3), "tofu")?.good).toBe(false);
    expect(ground.at(tile(3, 3)).map((item) => [item.kind, item.good])).toEqual([
      ["tofu", true],
      ["worms", true],
    ]);
  });

  it("shows a drop only to its dropper for 100 ticks, and dropped food for good", () => {
    const { game } = testGame();
    const healer = game.addPlayer(tile(30, 40), "healer", new InputQueue());
    const at = tile(3, 3);
    const dropped = { by: game.defender, on: 10 };
    game.ground.add({ kind: "tofu", tile: at, good: true, dropped });
    game.ground.add({ kind: "hammer", tile: at, good: false, dropped });
    const seen = (player: Player, tick: number) => game.ground.seenAt(at, player, tick).map(({ kind }) => kind);
    expect(seen(game.defender, 10)).toEqual(["hammer", "tofu"]);
    expect(seen(healer, 109)).toEqual([]);
    expect(seen(healer, 110)).toEqual(["hammer"]);
    expect(seen(healer, 1000)).toEqual(["hammer"]);
    expect(game.ground.takeOldest(at, "tofu", { player: healer, tick: 1000 })).toBeNull();
    expect(game.ground.at(at)).toHaveLength(2);
  });

  it("keeps a teammate's fresh drop out of a script's view", () => {
    const { game } = testGame();
    const healer = game.addPlayer(tile(30, 40), "healer", new InputQueue());
    const at = tile(3, 3);
    game.ground.add({ kind: "tofu", tile: at, good: true, dropped: { by: game.defender, on: 0 } });
    expect(new GameView(game, [], healer).groundAt(at)).toEqual([]);
    expect(new GameView(game, [], game.defender).groundAt(at)).toHaveLength(1);
  });
});
