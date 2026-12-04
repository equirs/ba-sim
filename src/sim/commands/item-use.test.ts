import { describe, expect, it, vi } from "vitest";
import { DEFENDER_DISPENSER, HEALER_DISPENSER } from "../arena-layout";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import { FOOD_ON_RUNNER, NOTHING_INTERESTING } from "./interactions";
import type { ItemKind } from "../items/items";
import { tilesAroundObject } from "../player/reach";
import { testGame } from "../test-game";
import { chebyshev, sameTile, tile } from "../tile";

const OPEN_FLOOR = tile(30, 25);

describe("using an item with no effect", () => {
  function usePlayer(item: ItemKind) {
    const { game, input } = testGame();
    game.defender.inventory.add(item);
    return { game, input, player: game.defender };
  }
  // leaves out the wave header
  const messages = (game: Game) => game.messages.slice(1).map(({ text }) => text);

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

describe("clicks around an arrive delay", () => {
  const AWAY = tile(30, 25);

  // walks to the machine, then ticks until the arrive delay has passed and the stock is due on the next tick
  function waitingToStock() {
    const { game, input } = testGame();
    const player = game.defender;
    input.push({ type: "interact", target: { kind: "dispenser" } });
    game.tick();
    while (!sameTile(player.position, DEFENDER_DISPENSER)) {
      game.tick();
    }
    game.tick();
    return { game, input, player };
  }

  it("lands a stock that waited out its delay, though a walk is clicked on that tick", () => {
    const { game, input, player } = waitingToStock();
    expect(player.inventory.count("tofu")).toBe(0);
    input.push({ type: "walk", target: AWAY });
    game.tick();
    expect(player.inventory.count("tofu")).toBe(9);
  });

  it("starts that walk the tick after the stock", () => {
    const { game, input, player } = waitingToStock();
    input.push({ type: "walk", target: AWAY });
    game.tick();
    expect(sameTile(player.position, DEFENDER_DISPENSER)).toBe(true);
    game.tick();
    expect(sameTile(player.position, DEFENDER_DISPENSER)).toBe(false);
  });

  it("lets a click during the delay tick replace the action", () => {
    const { game, input } = testGame();
    const player = game.defender;
    input.push({ type: "interact", target: { kind: "dispenser" } });
    game.tick();
    while (!sameTile(player.position, DEFENDER_DISPENSER)) {
      game.tick();
    }
    input.push({ type: "walk", target: AWAY });
    game.tick();
    game.tick();
    expect(player.inventory.count("tofu")).toBe(0);
  });

  it("lets a walk replace an action for a player already standing there", () => {
    const { game, input } = testGame();
    const player = game.defender;
    player.position = DEFENDER_DISPENSER;
    input.push({ type: "interact", target: { kind: "dispenser" } });
    input.push({ type: "walk", target: AWAY });
    game.tick();
    expect(player.inventory.count("tofu")).toBe(0);
  });

  // runs a player up to a healer that stands still, stopping the tick they arrive next to it
  function ranUpToHealer() {
    const { game, input } = testGame();
    const player = game.defender;
    player.position = tile(OPEN_FLOOR.x - 4, OPEN_FLOOR.y);
    player.inventory.add("poisoned-meat");
    game.poisonCall = "poisoned-meat";
    game.healers.spawnIfRoom(game);
    const healer = game.healers.list[0]!;
    healer.position = OPEN_FLOOR;
    healer.previousPosition = OPEN_FLOOR;
    healer.destination = OPEN_FLOOR;
    // a healer that sprayed and has no search due only moves on a roam roll, which never comes up here
    healer.lastSprayed = "player";
    healer.nextSearchOn = Number.POSITIVE_INFINITY;
    vi.spyOn(game.healerRng, "nextInt").mockReturnValue(1);
    input.push({ type: "interact", target: { kind: "healer", id: healer.id, food: "poisoned-meat" } });
    for (let tick = 0; tick < 6 && chebyshev(player.position, OPEN_FLOOR) > 1; tick++) {
      game.tick();
    }
    return { game, input, player, healer };
  }

  it("lands food on a healer the player ran up to, though a walk is clicked on that tick", () => {
    const { game, input, player, healer } = ranUpToHealer();
    expect(player.inventory.count("poisoned-meat")).toBe(1);
    input.push({ type: "walk", target: tile(OPEN_FLOOR.x - 8, OPEN_FLOOR.y) });
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(0);
    expect(healer.lastHit).toMatchObject({ amount: 4 });
  });

  it("starts that walk the tick after the food", () => {
    const { game, input, player } = ranUpToHealer();
    input.push({ type: "walk", target: tile(OPEN_FLOOR.x - 8, OPEN_FLOOR.y) });
    game.tick();
    expect(player.stepsThisTick).toEqual([]);
    game.tick();
    expect(player.stepsThisTick.length).toBeGreaterThan(0);
  });

  it("loses a food click on the tick a pending food lands", () => {
    const { game, input, player, healer } = ranUpToHealer();
    player.inventory.add("poisoned-meat");
    const food = { type: "interact", target: { kind: "healer", id: healer.id, food: "poisoned-meat" } } as const;
    input.push(food);
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(1);
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(1);
  });

  it("lands a food clicked just after the first disappears on the next tick", () => {
    const { game, input, player, healer } = ranUpToHealer();
    player.inventory.add("poisoned-meat");
    const food = { type: "interact", target: { kind: "healer", id: healer.id, food: "poisoned-meat" } } as const;
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(1);
    input.push(food);
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(0);
  });

  it("lets a walk replace food clicked on the same tick", () => {
    const { game, input, player, healer } = ranUpToHealer();
    game.tick();
    game.tick();
    player.inventory.add("poisoned-meat");
    input.push({ type: "interact", target: { kind: "healer", id: healer.id, food: "poisoned-meat" } });
    input.push({ type: "walk", target: tile(OPEN_FLOOR.x - 8, OPEN_FLOOR.y) });
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(1);
  });

  // walks a player up to a still healer with no food click pending, stopping the tick they arrive next to it
  function walkedUpToHealer() {
    const { game, input, player, healer } = ranUpToHealer();
    player.inventory.add("poisoned-meat");
    player.interaction = null;
    player.stop();
    player.position = tile(OPEN_FLOOR.x - 3, OPEN_FLOOR.y);
    input.push({ type: "walk", target: tile(OPEN_FLOOR.x - 1, OPEN_FLOOR.y) });
    game.tick();
    const food = { type: "interact", target: { kind: "healer", id: healer.id, food: "poisoned-meat" } } as const;
    return { game, input, player, healer, food };
  }

  it("waits a tick for a food clicked right after a step", () => {
    const { game, input, player, food } = walkedUpToHealer();
    input.push(food);
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(2);
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(1);
  });

  it("lands that food though the healer steps away on the landing tick", () => {
    const { game, input, player, healer, food } = walkedUpToHealer();
    input.push(food);
    game.tick();
    healer.destination = tile(OPEN_FLOOR.x + 6, OPEN_FLOOR.y);
    game.tick();
    expect(healer.position).not.toEqual(OPEN_FLOOR);
    expect(player.inventory.count("poisoned-meat")).toBe(1);
  });

  it("lands a food clicked by a standing player a tick after the walk", () => {
    const { game, input, player, food } = walkedUpToHealer();
    game.tick();
    input.push(food);
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(1);
  });

  it("says poison food only works on healers when used on a runner", () => {
    const { game, input } = testGame();
    const player = game.defender;
    player.inventory.add("poisoned-meat");
    game.runners.spawnIfRoom(game);
    const runner = game.runners.list[0]!;
    player.position = tile(runner.position.x + 1, runner.position.y);
    input.push({
      type: "interact",
      target: { kind: "use", item: "poisoned-meat", on: { kind: "runner", id: runner.id } },
    });
    game.tick();
    expect(game.messages.at(-1)!.text).toBe(FOOD_ON_RUNNER);
    expect(player.inventory.count("poisoned-meat")).toBe(1);
  });

  it("re-paths to a healer that has stepped out of reach", () => {
    const { game, input, player, healer, food } = walkedUpToHealer();
    healer.destination = tile(OPEN_FLOOR.x + 6, OPEN_FLOOR.y);
    game.tick();
    input.push(food);
    game.tick();
    expect(player.inventory.count("poisoned-meat")).toBe(2);
    expect(player.interaction).not.toBeNull();
    expect(player.stepsThisTick.length).toBeGreaterThan(0);
  });
});
