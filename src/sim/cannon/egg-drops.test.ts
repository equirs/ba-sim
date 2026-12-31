import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { GameOptions } from "../game-options";
import type { GroundItem } from "../items/ground-items";
import { testGame } from "../test-game";
import { tile } from "../tile";

const eggs = (items: readonly GroundItem[]) => items.filter(({ kind }) => kind.endsWith("-egg"));

function withDrop(shape: number, options: Partial<GameOptions> = {}) {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false, ...options });
  game.rolls.eggDrop = (shapes) => shapes[shape]!;
  game.eggDrops.drop(game, tile(30, 30));
  return game;
}

describe("egg drops", () => {
  it("drop 2 of each color in one of the shapes", () => {
    const game = withDrop(0);
    const dropped = eggs(game.ground.all()).map(({ kind, tile: { x, y } }) => `${kind} ${x - 30},${y - 30}`);
    expect(dropped.sort()).toEqual(
      ["blue-egg 0,0", "blue-egg 0,1", "green-egg 0,-1", "green-egg 1,0", "red-egg -1,-1", "red-egg -1,0"].sort(),
    );
  });

  it("fall on the penance's tile when their own is blocked", () => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    game.rolls.eggDrop = (shapes) => shapes[0]!;
    game.map.isWalkable = (t) => t.x !== 30 || t.y !== 31;
    game.eggDrops.drop(game, tile(30, 30));
    expect(eggs(game.ground.at(tile(30, 30)))).toHaveLength(2);
  });

  it("fall on the penance's tile instead of a trap's", () => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    game.rolls.eggDrop = (shapes) => shapes[1]!;
    const { x, y } = game.traps.east.tile;
    const at = tile(x - 1, y + 1);
    game.eggDrops.drop(game, at);
    expect(eggs(game.ground.at(game.traps.east.tile))).toEqual([]);
    expect(
      eggs(game.ground.at(at))
        .map(({ kind }) => kind)
        .sort(),
    ).toEqual(["blue-egg", "red-egg"]);
  });

  it("disappear after 199 ticks", () => {
    const game = withDrop(0);
    for (let tick = 0; tick < 198; tick++) {
      game.tick();
    }
    expect(eggs(game.ground.all())).toHaveLength(6);
    game.tick();
    expect(eggs(game.ground.all())).toEqual([]);
  });
});

describe("taking an egg", () => {
  const onEgg = (role: "collector" | "attacker", options: Partial<GameOptions> = {}) => {
    const game = withDrop(0, options);
    const input = new InputQueue();
    const player = game.addPlayer(tile(29, 30), role, input);
    const take = { type: "interact", target: { kind: "ground-item", tile: tile(29, 30), item: "red-egg" } } as const;
    return { game, input, player, take };
  };

  it("goes in the bag on the called color", () => {
    const { game, input, player, take } = onEgg("collector");
    game.eggCall = "red-egg";
    input.push(take);
    game.tick();
    expect(player.eggBag).toEqual(["red-egg"]);
    expect(player.inventory.count("red-egg")).toBe(0);
  });

  it("explodes on another color, splatting the collector for 5 a tick later", () => {
    const { game, input, player, take } = onEgg("collector");
    game.eggCall = "green-egg";
    input.push(take);
    game.tick();
    expect(player.eggBag).toEqual([]);
    expect(game.ground.at(tile(29, 30)).some(({ kind }) => kind === "red-egg")).toBe(false);
    expect(game.messages.at(-1)!.text).toBe("The egg exploded.");
    game.tick();
    expect(player.health.hits).toMatchObject([{ amount: 5, tick: game.ticks }]);
  });

  it("is only for the collector", () => {
    const { game, input, take } = onEgg("attacker");
    input.push(take);
    game.tick();
    expect(game.ground.at(tile(29, 30)).some(({ kind }) => kind === "red-egg")).toBe(true);
    expect(game.messages.at(-1)!.text).toBe("Only the Collector can pick up penance eggs.");
  });

  it.each([
    [1, 2],
    [2, 4],
    [3, 6],
    [4, 7],
    [5, 8],
  ])("goes in the inventory once a level %i bag holds %i", (collectorLevel, capacity) => {
    const { game, input, player, take } = onEgg("collector", { collectorLevel });
    game.eggCall = "red-egg";
    player.eggBag = Array.from({ length: capacity }, () => "red-egg" as const);
    input.push(take);
    game.tick();
    expect(player.eggBag).toHaveLength(capacity);
    expect(player.inventory.count("red-egg")).toBe(1);
  });
});

describe("emptying the bag", () => {
  it("moves its eggs to the inventory at once", () => {
    const { game } = testGame();
    const input = new InputQueue();
    const player = game.addPlayer(tile(30, 30), "collector", input);
    player.eggBag = ["red-egg", "red-egg"];
    input.push({ type: "empty-bag" });
    game.tick();
    expect(player.eggBag).toEqual([]);
    expect(player.inventory.count("red-egg")).toBe(2);
  });

  it("says so when it's empty", () => {
    const { game } = testGame();
    const input = new InputQueue();
    game.addPlayer(tile(30, 30), "collector", input);
    input.push({ type: "empty-bag" });
    game.tick();
    expect(game.messages.at(-1)!.text).toBe("The bag is empty.");
  });
});

describe("the penance that drop eggs", () => {
  it("includes a killed fighter, when fighters and rangers are on", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    while (game.ticks < 10) {
      game.tick();
    }
    const group = game.combat.fighter;
    group.kill(group.list[0]!, game.ticks);
    expect(eggs(game.ground.all())).toEqual([]);
    game.tick();
    game.tick();
    game.tick();
    expect(eggs(game.ground.all())).toHaveLength(6);
  });
});
