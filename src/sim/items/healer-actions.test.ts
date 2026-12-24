import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import { Healer } from "../penance/healers/healer";
import { POISON_FOODS } from "./items";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";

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

  it("takes one vial without a message", () => {
    const { game } = testGame();
    const healer = healerSeat(game, tile(35, 15));
    healer.interaction = { kind: "healer-dispenser", take: "vial" };
    const before = game.messages.length;
    game.tick();
    game.tick();
    expect(healer.inventory.count("vial")).toBe(1);
    expect(game.messages).toHaveLength(before);
  });

  describe("a dispenser click on the tick a pending take lands", () => {
    const worms = { type: "interact", target: { kind: "healer-dispenser", take: "poisoned-worms" } } as const;

    // returns a healer player on the arrive delay tick of a take clicked from afar
    function arrivingToTake() {
      const { game } = testGame();
      const input = new InputQueue();
      const healer = game.addPlayer(tile(35, 19), "healer", input);
      input.push(worms);
      while (!healer.arriving) {
        game.tick();
      }
      return { game, input, healer };
    }

    it("is ignored", () => {
      const { game, input, healer } = arrivingToTake();
      input.push(worms);
      game.tick();
      expect(healer.inventory.count("poisoned-worms")).toBe(5);
      game.tick();
      expect(healer.inventory.count("poisoned-worms")).toBe(5);
    });

    it("is ignored for a different food too", () => {
      const { game, input, healer } = arrivingToTake();
      input.push({ type: "interact", target: { kind: "healer-dispenser", take: "poisoned-tofu" } });
      game.tick();
      game.tick();
      expect(healer.inventory.count("poisoned-worms")).toBe(5);
      expect(healer.inventory.count("poisoned-tofu")).toBe(0);
    });

    it("takes more when clicked a tick later", () => {
      const { game, input, healer } = arrivingToTake();
      game.tick();
      input.push(worms);
      game.tick();
      expect(healer.inventory.count("poisoned-worms")).toBe(10);
    });
  });

  // returns a standing healer player next to a healer with the called food
  function feeding() {
    const { game } = testGame({ healerControl: { all: { roam: "stay", prefer: ["healer"] } } });
    game.defender.position = tile(16, 16);
    while (game.ticks < 10) {
      game.tick();
    }
    const target = game.healers.list[0]!;
    target.position = tile(30, 30);
    target.previousPosition = target.position;
    target.destination = target.position;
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

  it("counts only the called food a healer eats", () => {
    const { game, target, player } = feeding();
    const wrongFood = POISON_FOODS.find((food) => food !== game.poisonCall)!;
    player.inventory.add(wrongFood);
    player.interaction = { kind: "healer", id: target.id, food: wrongFood };
    game.tick();
    expect(target.foodsEaten).toBe(0);
    player.interaction = { kind: "healer", id: target.id, food: game.poisonCall };
    game.tick();
    expect(target.foodsEaten).toBe(1);
  });

  it("steps to a healer on a diagonal, which body blocks it against the wall", () => {
    const { game } = testGame({ wave: 5, seed: 3, healerControl: { all: { prefer: ["defender"] } } });
    game.defender.position = tile(45, 35);
    const input = new InputQueue();
    const player = game.addPlayer(tile(43, 44), "healer", input);
    player.inventory.add(game.poisonCall);
    while (game.healers.list.length === 0) {
      game.tick();
    }
    const [healer] = game.healers.list;
    game.tick();
    input.push({ type: "interact", target: { kind: "healer", id: healer!.id, food: game.poisonCall } });
    const food = player.inventory.count(game.poisonCall);
    game.tick();
    expect(player.position).toEqual(tile(44, 44));
    expect(player.inventory.count(game.poisonCall)).toBe(food);
    game.tick();
    expect(healer!.position).toEqual(tile(44, 45));
    expect(player.inventory.count(game.poisonCall)).toBe(food - 1);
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

describe("alchemy", () => {
  const hornSlot = (player: { inventory: { slots: readonly unknown[] } }) =>
    player.inventory.slots.indexOf("healer-horn");

  function healerGame() {
    const { game } = testGame();
    const input = new InputQueue();
    const healer = game.addPlayer(tile(30, 40), "healer", input);
    return { game, input, healer };
  }

  it("frees the horn's slot on the next tick after the click, for 0 gp", () => {
    const { game, input, healer } = healerGame();
    const slot = hornSlot(healer);
    input.push({ type: "alch", spell: "high", slot });
    expect(healer.inventory.slots[slot]).toBe("healer-horn");
    game.tick();
    expect(healer.inventory.slots[slot]).toBeNull();
    expect(healer.alchedOn).toBe(game.ticks);
    expect(healer.inventory.slots.every((item) => item === null)).toBe(true);
  });

  it("casts low level alchemy too", () => {
    const { game, input, healer } = healerGame();
    input.push({ type: "alch", spell: "low", slot: hornSlot(healer) });
    game.tick();
    expect(hornSlot(healer)).toBe(-1);
  });

  it("keeps a walk going through the cast, and its animation through the walk", () => {
    const { game, input, healer } = healerGame();
    input.push({ type: "walk", target: tile(30, 45) });
    game.tick();
    const during = healer.position;
    input.push({ type: "alch", spell: "high", slot: hornSlot(healer) });
    game.tick();
    expect(healer.position).not.toEqual(during);
    expect(healer.appearance.animation).toEqual({ kind: "high-alch", tick: game.ticks });
    game.tick();
    expect(healer.appearance.animation?.kind).toBe("high-alch");
  });

  it("plays the spell's own animation", () => {
    const { game, input, healer } = healerGame();
    input.push({ type: "alch", spell: "low", slot: hornSlot(healer) });
    game.tick();
    expect(healer.appearance.animation?.kind).toBe("low-alch");
  });

  it("does nothing for a player without the ring", () => {
    const { game, input } = testGame();
    const slot = game.defender.inventory.slots.indexOf("horn");
    input.push({ type: "alch", spell: "high", slot });
    game.tick();
    expect(game.defender.inventory.slots[slot]).toBe("horn");
    expect(game.defender.alchedOn).toBeNull();
  });

  it("leaves other items alone", () => {
    const { game, input, healer } = healerGame();
    healer.inventory.add("vial");
    const slot = healer.inventory.slots.indexOf("vial");
    input.push({ type: "alch", spell: "high", slot });
    game.tick();
    expect(healer.inventory.slots[slot]).toBe("vial");
    expect(game.messages.at(-1)).toMatchObject({ text: "Nothing interesting happens.", to: healer });
  });

  it("ignores an empty slot", () => {
    const { game, input, healer } = healerGame();
    input.push({ type: "alch", spell: "high", slot: 27 });
    game.tick();
    expect(healer.alchedOn).toBeNull();
  });
});

describe("the health bar estimate", () => {
  const healer = (hitpoints: number, max: number) => {
    const made = new Healer(1, tile(1, 1), max, 0);
    made.hitpoints = hitpoints;
    return made.estimatedHitpoints;
  };

  it("is exact when the bar has a step per hitpoint", () => {
    expect([27, 13, 1].map((hp) => healer(hp, 27))).toEqual([27, 13, 1]);
  });

  it("gives the lowest hitpoints that fit a step when it doesn't", () => {
    expect(healer(76, 76)).toBe(76);
    expect(healer(50, 76)).toBeLessThanOrEqual(50);
    expect(healer(50, 76)).toBeGreaterThanOrEqual(48);
  });

  it("reads 0 for a dead healer and at least 1 for a live one", () => {
    expect(healer(0, 76)).toBe(0);
    expect(healer(1, 76)).toBe(1);
  });
});
