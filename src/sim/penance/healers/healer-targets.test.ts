import { describe, expect, it } from "vitest";
import { Runner } from "../runners/runner";
import { testGame } from "../../test-game";
import { damageBy } from "../hits";
import { chebyshev, tile, type Tile } from "../../tile";
import { firstHealer, hiddenDefender, tickUntil } from "./healer-test-game";

// the defender's tile at the end of each tick, then the first healer's tile from tick 11, on wave 1
const PLAYER_TILES: Readonly<Record<number, Tile>> = {
  10: tile(42, 27),
  11: tile(42, 29),
  12: tile(43, 31),
  13: tile(44, 33),
  14: tile(45, 34),
  15: tile(45, 34),
  16: tile(43, 36),
  17: tile(41, 37),
  18: tile(39, 39),
  19: tile(37, 41),
  20: tile(35, 43),
};
const HEALER_TILES: readonly Tile[] = [
  tile(42, 45),
  tile(42, 45),
  tile(43, 44),
  tile(44, 43),
  tile(45, 42),
  tile(45, 41),
  tile(44, 40),
  tile(43, 39),
  tile(42, 39),
  tile(41, 40),
  tile(40, 41),
];

describe("healer targets", () => {
  it("sees a runner that spawned first on its tile from this tick", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    healer.position = tile(38, 39);
    const runner = new Runner(1, tile(42, 39), 5);
    runner.destination = tile(44, 39);
    runner.spawnedOn = 5;
    game.runners.add(runner);
    healer.target = { kind: "runner", runner };
    healer.lastSprayed = "player";
    game.tick();
    expect(runner.position).toEqual(tile(43, 39));
    expect(healer.destination).toEqual(tile(42, 39));
  });

  it("stays at the spawn without a seen player", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    tickUntil(game, 19);
    expect(healer.position).toEqual(tile(42, 45));
    expect(healer.target).toBeNull();
  });

  it("targets a seen player the tick after spawning", () => {
    const { game } = testGame();
    game.defender.position = tile(44, 38);
    const healer = firstHealer(game);
    expect(healer.target).toBeNull();
    game.tick();
    expect(healer.target).toEqual({ kind: "player", player: game.defender });
    expect(healer.position).toEqual(tile(43, 44));
  });

  it("ignores players past 15 tiles", () => {
    const { game } = testGame();
    game.defender.position = tile(42, 29);
    const healer = firstHealer(game);
    game.tick();
    expect(healer.target).toBeNull();
  });

  it("follows the player tile by tile", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    const tiles: Tile[] = [];
    for (let tick = 11; tick <= 21; tick++) {
      game.defender.position = PLAYER_TILES[tick - 1]!;
      game.tick();
      tiles.push(healer.position);
    }
    expect(tiles).toEqual(HEALER_TILES);
  });

  it("sprays a player next to it", () => {
    const { game } = testGame();
    game.defender.position = tile(43, 45);
    const healer = firstHealer(game);
    game.tick();
    expect(healer.target).toBeNull();
    expect(healer.lastSprayed).toBe("player");
    expect(game.messages.map(({ text }) => text)).toContain("You have been poisoned!");
    expect(game.messages.at(-1)!.to).toBe(game.defender);
  });

  it("steps off a player's tile without spraying, and sprays a tick later", () => {
    const { game } = testGame();
    const healer = firstHealer(game);
    game.defender.position = tile(42, 39);
    healer.position = game.defender.position;
    healer.target = { kind: "player", player: game.defender };
    game.tick();
    expect(chebyshev(healer.position, game.defender.position)).toBe(1);
    expect(healer.sprayedOn).toBeNull();
    game.tick();
    expect(healer.sprayedOn).toBe(game.ticks);
  });

  it("only messages the player the first time it is sprayed while poisoned", () => {
    const { game } = testGame();
    game.defender.position = tile(43, 45);
    firstHealer(game);
    tickUntil(game, 40);
    const poisons = game.messages.filter(({ text }) => text === "You have been poisoned!");
    expect(poisons).toHaveLength(1);
  });

  it("poisons the player for 2, 31 ticks after the spray", () => {
    const { game } = testGame();
    game.defender.position = tile(43, 45);
    firstHealer(game);
    game.tick();
    const sprayedOn = game.ticks;
    tickUntil(game, sprayedOn + 31);
    expect(game.defender.health.hits[0]).toMatchObject({ amount: 2, tick: sprayedOn + 31, style: "poison" });
  });

  it("stands at the spawn until it first has a target on every seed", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { game } = testGame({ seed });
      game.defender.position = tile(16, 16);
      tickUntil(game, 40);
      expect(game.healers.list.map((healer) => healer.position)).toEqual([tile(42, 45), tile(42, 45)]);
    }
  });

  // tiles from wave 2, where the healer sprays a player who ran next to it
  it("walks to the destination left from the tick before a first-check spray", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    game.rolls.healerRoam = () => null;
    healer.position = tile(39, 42);
    healer.target = { kind: "player", player: game.defender };
    game.defender.position = tile(35, 43);
    game.tick();
    expect(healer.position).toEqual(tile(38, 43));
    game.defender.position = tile(37, 43);
    game.tick();
    expect(healer.position).toEqual(tile(38, 43));
    expect(healer.lastSprayed).toBe("player");
    game.defender.position = tile(35, 44);
    game.tick();
    expect(healer.position).toEqual(tile(37, 43));
    game.tick();
    expect(healer.position).toEqual(tile(36, 43));
    game.tick();
    expect(healer.position).toEqual(tile(36, 43));
  });

  it("has no destination left after a second-check spray", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    game.rolls.healerRoam = () => null;
    healer.position = tile(39, 43);
    healer.target = { kind: "player", player: game.defender };
    game.defender.position = tile(37, 43);
    game.tick();
    expect(healer.position).toEqual(tile(38, 43));
    expect(healer.lastSprayed).toBe("player");
    game.defender.position = tile(35, 43);
    game.tick();
    game.tick();
    expect(healer.position).toEqual(tile(38, 43));
  });

  it("first rolls to roam on the tick after a spray", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    let rolls = 0;
    game.rolls.healerRoam = () => {
      rolls++;
      return null;
    };
    healer.position = tile(38, 43);
    healer.target = { kind: "player", player: game.defender };
    game.defender.position = tile(37, 43);
    game.tick();
    expect(healer.lastSprayed).toBe("player");
    expect(rolls).toBe(0);
    game.tick();
    expect(rolls).toBe(1);
  });

  it("searches for a runner 5 ticks after a spray and every 3 after that", () => {
    const { game } = testGame();
    game.defender.position = tile(43, 45);
    const healer = firstHealer(game);
    game.tick();
    const sprayed = game.ticks;
    game.defender.position = tile(16, 16);
    healer.destination = healer.position;
    const runner = new Runner(1, tile(16, 17), 5);
    game.runners.add(runner);
    tickUntil(game, sprayed + 7);
    expect(healer.target).toBeNull();
    runner.position = tile(healer.position.x + 3, healer.position.y);
    runner.destination = runner.position;
    game.tick();
    expect(healer.target).toEqual({ kind: "runner", runner });
    expect(game.ticks).toBe(sprayed + 8);
  });

  it("searches for a player every tick from 3 ticks after spraying a runner", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    game.tick();
    healer.lastSprayed = "runner";
    healer.nextSearchOn = game.ticks + 3;
    tickUntil(game, game.ticks + 5);
    expect(healer.target).toBeNull();
    game.defender.position = tile(healer.position.x + 5, healer.position.y);
    game.tick();
    expect(healer.target?.kind).toBe("player");
  });

  it("drops a runner that left the arena for a player", () => {
    const { game } = testGame();
    game.defender.position = tile(16, 16);
    const healer = firstHealer(game);
    const runner = new Runner(1, tile(30, 45), 5);
    game.runners.add(runner);
    healer.target = { kind: "runner", runner };
    healer.lastSprayed = "player";
    game.runners.list = [];
    game.defender.position = tile(44, 38);
    game.tick();
    expect(healer.target).toEqual({ kind: "player", player: game.defender });
  });

  it("heals a runner to full with its spray", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    const runner = new Runner(1, tile(healer.position.x + 1, healer.position.y), 5);
    game.runners.add(runner);
    runner.takeHit(3, game.ticks, damageBy(game.defender));
    healer.target = { kind: "runner", runner };
    tickUntil(game, game.ticks + 1);
    expect(healer.lastSprayed).toBe("runner");
    expect(runner.hitpoints).toBe(runner.maxHitpoints);
  });
});
