import { describe, expect, it } from "vitest";
import { HEALER_DISPENSER } from "./arena-layout";
import { InputQueue } from "./controller";
import type { Game } from "./game";
import { NOTHING_INTERESTING } from "./interactions";
import type { ItemKind } from "./items";
import { tilesAroundObject } from "./reach";
import { testGame } from "./test-game";
import { chebyshev, sameTile, tile } from "./tile";

const OPEN_FLOOR = tile(30, 25);

describe("using an item with no effect", () => {
  function usePlayer(item: ItemKind) {
    const { game, input } = testGame();
    game.defender.inventory.add(item);
    return { game, input, player: game.defender };
  }
  const messages = (game: Game) => game.messages.map(({ text }) => text);

  it("answers on the next tick for an item used on another", () => {
    const { game, input } = usePlayer("vial");
    game.defender.inventory.add("tofu");
    input.push({ type: "use-item", from: 1, to: 2 });
    expect(messages(game)).toEqual([]);
    game.tick();
    expect(messages(game)).toEqual([NOTHING_INTERESTING]);
  });

  it("walks to an object first, then waits out the arrive delay", () => {
    const { game, input, player } = usePlayer("vial");
    input.push({ type: "interact", target: { kind: "use", item: "vial", on: { kind: "healer-dispenser" } } });
    game.tick();
    expect(messages(game)).toEqual([]);
    while (!sameTile(player.position, HEALER_DISPENSER)) {
      game.tick();
    }
    expect(messages(game)).toEqual([]);
    game.tick();
    expect(messages(game)).toEqual([]);
    game.tick();
    expect(messages(game)).toEqual([NOTHING_INTERESTING]);
    expect(player.inventory.count("vial")).toBe(1);
    expect(player.interaction).toBeNull();
  });

  it("walks next to a teammate and follows them", () => {
    const { game, input, player } = usePlayer("vial");
    player.position = OPEN_FLOOR;
    const start = tile(OPEN_FLOOR.x + 5, OPEN_FLOOR.y);
    game.addPlayer(start, "collector", new InputQueue());
    input.push({ type: "interact", target: { kind: "use", item: "vial", on: { kind: "player", index: 1 } } });
    game.tick();
    for (let tick = 0; tick < 10 && player.interaction !== null; tick++) {
      game.tick();
    }
    expect(messages(game)).toEqual([NOTHING_INTERESTING]);
    expect(chebyshev(player.position, start)).toBe(1);
  });

  it("reaches an egg launcher on its blocked tile", () => {
    const { game, input, player } = usePlayer("vial");
    const on = { kind: "egg-launcher", tile: game.layout.eggLaunchers[0]! } as const;
    expect(game.map.isWalkable(on.tile)).toBe(false);
    input.push({ type: "interact", target: { kind: "use", item: "vial", on } });
    game.tick();
    for (let tick = 0; tick < 40 && player.interaction !== null; tick++) {
      game.tick();
    }
    expect(messages(game)).toEqual([NOTHING_INTERESTING]);
    expect(chebyshev(player.position, on.tile)).toBe(1);
  });

  it("stops walking when the item is gone", () => {
    const { game, input, player } = usePlayer("vial");
    input.push({
      type: "interact",
      target: {
        kind: "use",
        item: "vial",
        on: { kind: "object", id: 1, name: "Rock", tile: tile(30, 20), width: 1, height: 1 },
      },
    });
    player.inventory.remove("vial");
    game.tick();
    expect(player.interaction).toBeNull();
    expect(player.destination).toBeNull();
    expect(messages(game)).toEqual([]);
  });

  it("walks as near as it can to an object out of reach, then can't reach it", () => {
    const { game, input, player } = usePlayer("vial");
    const walled = { kind: "object", id: 1, name: "Rock", tile: tile(0, 0), width: 1, height: 1 } as const;
    input.push({ type: "interact", target: { kind: "use", item: "vial", on: walled } });
    game.tick();
    for (let tick = 0; tick < 60 && player.interaction !== null; tick++) {
      game.tick();
    }
    expect(messages(game)).toEqual(["I can't reach that!"]);
    expect(player.inventory.count("vial")).toBe(1);
  });
});

describe("tiles around an object", () => {
  it("lists the walkable tiles beside each edge of a 2x2 object", () => {
    const { game } = testGame();
    const object = { kind: "object", id: 1, name: "Rock", tile: tile(30, 20), width: 2, height: 2 } as const;
    const tiles = tilesAroundObject(game.map, object).map(({ x, y }) => `${x},${y}`);
    expect(tiles).toEqual(expect.arrayContaining(["29,20", "32,21", "30,19", "31,22"]));
    expect(tiles).not.toContain("29,19");
  });
});
