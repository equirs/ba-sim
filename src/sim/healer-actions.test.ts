import { describe, expect, it } from "vitest";
import type { Game } from "./game";
import { POISON_FOODS } from "./items";
import { testGame } from "./test-game";
import { tile, type Tile } from "./tile";

describe("healer role", () => {
  function healerSeat(game: Game, at: Tile) {
    return game.addPlayer(at, "healer", { takeCommands: () => [] });
  }

  it("stocks a vial and fills free slots in turn", () => {
    const { game } = testGame();
    const healer = healerSeat(game, tile(35, 15));
    healer.interaction = { kind: "healer-dispenser" };
    game.tick();
    game.tick();
    expect(healer.inventory.count("vial")).toBe(1);
    expect(healer.inventory.count("healer-horn")).toBe(1);
    expect(POISON_FOODS.map((food) => healer.inventory.count(food))).toEqual([9, 9, 8]);
  });

  it("takes five of a food", () => {
    const { game } = testGame();
    const healer = healerSeat(game, tile(35, 15));
    healer.interaction = { kind: "healer-dispenser", take: "poisoned-worms" };
    game.tick();
    game.tick();
    expect(healer.inventory.count("poisoned-worms")).toBe(5);
  });

  it("takes one vial", () => {
    const { game } = testGame();
    const healer = healerSeat(game, tile(35, 15));
    healer.interaction = { kind: "healer-dispenser", take: "vial" };
    game.tick();
    game.tick();
    expect(healer.inventory.count("vial")).toBe(1);
    expect(game.messages.at(-1)!.text).toBe("You take some Healing vial from the dispensor.");
  });

  // returns a standing healer player next to a healer with the called food
  function feeding() {
    const { game } = testGame();
    game.defender.position = tile(16, 16);
    while (game.ticks < 10) {
      game.tick();
    }
    const target = game.healers.list[0]!;
    target.position = tile(30, 30);
    target.previousPosition = target.position;
    game.healers.list = [target];
    const player = healerSeat(game, tile(31, 30));
    for (let i = 0; i < 3; i++) {
      player.inventory.add(game.poisonCall);
    }
    return { game, target, player };
  }

  it("uses food every tick when standing next to the healer", () => {
    const { game, target, player } = feeding();
    const food = { kind: "healer", id: target.id, food: game.poisonCall } as const;
    player.interaction = food;
    game.tick();
    player.interaction = food;
    game.tick();
    expect(player.inventory.count(game.poisonCall)).toBe(1);
    expect(target.hitpoints).toBeLessThanOrEqual(target.maxHitpoints - 8);
  });

  it("lands the next food a tick after the first, even after moving", () => {
    const { game, target, player } = feeding();
    target.position = tile(42, 39);
    target.previousPosition = target.position;
    target.destination = target.position;
    target.lastSprayed = "runner";
    target.nextSearchOn = Infinity;
    game.healerRng.nextInt = () => 1;
    player.position = tile(45, 39);
    const food = { kind: "healer", id: target.id, food: game.poisonCall } as const;
    player.interaction = food;
    while (player.inventory.count(game.poisonCall) === 3) {
      game.tick();
    }
    const first = game.ticks;
    player.interaction = food;
    while (player.inventory.count(game.poisonCall) === 2) {
      game.tick();
    }
    expect(game.ticks).toBe(first + 1);
  });

  it("loses wrong food without damage", () => {
    const { game, target, player } = feeding();
    const wrong = POISON_FOODS.find((food) => food !== game.poisonCall)!;
    player.inventory.add(wrong);
    player.interaction = { kind: "healer", id: target.id, food: wrong };
    game.tick();
    expect(player.inventory.count(wrong)).toBe(0);
    expect(target.hitpoints).toBe(target.maxHitpoints);
    expect(game.messages.at(-1)!.text).toContain("wrong type");
  });
});
