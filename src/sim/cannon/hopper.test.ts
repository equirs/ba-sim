import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { EGG_ITEMS } from "../items/items";
import type { Player } from "../player/player";
import { testGame } from "../test-game";
import { tile } from "../tile";
import { HOPPER_CAP } from "../../ba-sim/mechanics";

const EAST_LAUNCHER = tile(40, 34);

function giveEggs(player: Player): void {
  for (const egg of EGG_ITEMS) {
    for (let i = 0; i < 5; i++) {
      player.inventory.add(egg);
    }
  }
}

describe("the egg hopper", () => {
  const EAST_HOPPER = tile(41, 34);
  const atHopper = () => {
    const { game } = testGame();
    const input = new InputQueue();
    const player = game.addPlayer(tile(41, 31), "collector", input);
    giveEggs(player);
    return { game, input, player, load: { type: "interact", target: { kind: "hopper", tile: EAST_HOPPER } } as const };
  };

  it("loads every egg the tick after the player arrives", () => {
    const { game, input, player, load } = atHopper();
    input.push(load);
    game.tick();
    expect(player.position).toEqual(tile(41, 33));
    expect(game.cannon.count("red")).toBe(0);
    game.tick();
    expect(["red", "green", "blue"].map((egg) => game.cannon.count(egg as "red"))).toEqual([5, 5, 5]);
    expect(player.inventory.count("red-egg")).toBe(0);
    expect(player.appearance.animation).toEqual({ kind: "load", tick: game.ticks });
    expect(game.messages.at(-1)!.text).toBe("You load the hopper.");
  });

  it("loads just the egg used on it", () => {
    const { game, input, player } = atHopper();
    input.push({
      type: "interact",
      target: { kind: "use", item: "red-egg", on: { kind: "hopper", tile: EAST_HOPPER } },
    });
    game.tick();
    for (let tick = 0; tick < 10 && player.interaction !== null; tick++) {
      game.tick();
    }
    expect(["red", "green", "blue"].map((egg) => game.cannon.count(egg as "red"))).toEqual([1, 0, 0]);
    expect(player.inventory.count("red-egg")).toBe(4);
    expect(game.messages.at(-1)!.text).toBe("You load the hopper.");
  });

  it("keeps what doesn't fit, and says so", () => {
    const { game, input, player, load } = atHopper();
    game.cannon.load("red", 3);
    input.push(load);
    game.tick();
    game.tick();
    expect(game.cannon.count("red")).toBe(HOPPER_CAP);
    expect(player.inventory.count("red-egg")).toBe(3);
    expect(game.messages.map(({ text }) => text)).toContain("You can't load any more explosive eggs.");
  });

  it("loads the collection bag's eggs before the inventory's", () => {
    const { game, input, player, load } = atHopper();
    player.eggBag = ["red-egg", "green-egg", "red-egg"];
    game.cannon.load("red", 3);
    input.push(load);
    game.tick();
    game.tick();
    expect(game.cannon.count("red")).toBe(HOPPER_CAP);
    expect(player.eggBag).toEqual([]);
    expect(player.inventory.count("red-egg")).toBe(5);
    expect(player.inventory.count("green-egg")).toBe(1);
  });

  it("loads from a bag alone", () => {
    const { game, input, player, load } = atHopper();
    EGG_ITEMS.forEach((egg) => {
      while (player.inventory.remove(egg));
    });
    player.eggBag = ["blue-egg", "blue-egg"];
    input.push(load);
    game.tick();
    game.tick();
    expect(player.eggBag).toEqual([]);
    expect(game.messages.at(-1)!.text).toBe("You load the hopper.");
  });
});

describe("loaded eggs", () => {
  const loadedOnScrollerOrder = (pidOrder: "scroller-first" | "scroller-last") => {
    const { game } = testGame({ pidOrder, spawnHealers: false });
    const input = new InputQueue();
    game.addPlayer(tile(16, 16), "attacker", new InputQueue(), { scroller: true });
    giveEggs(game.addPlayer(tile(41, 33), "collector", input));
    input.push({ type: "interact", target: { kind: "hopper", tile: tile(41, 34) } });
    game.tick();
    return game;
  };

  it("can fire on the load's tick when the scroller's turn comes after the collector's", () => {
    const game = loadedOnScrollerOrder("scroller-last");
    expect(game.cannon.count("red")).toBe(5);
    expect(game.cannon.ready("red")).toBe(5);
  });

  it("can fire a tick later when the scroller's turn comes before the collector's", () => {
    const game = loadedOnScrollerOrder("scroller-first");
    expect(game.cannon.count("red")).toBe(5);
    expect(game.cannon.ready("red")).toBe(0);
    game.tick();
    expect(game.cannon.ready("red")).toBe(5);
  });
});

describe("loading with an interface open", () => {
  it("breaks the scroller's open interface once their queue runs", () => {
    const { game } = testGame();
    const input = new InputQueue();
    giveEggs(game.addPlayer(tile(41, 33), "collector", input));
    game.schedule.clickPrayer(false);
    input.push({ type: "interact", target: { kind: "hopper", tile: tile(41, 34) } });
    game.tick();
    game.tick();
    expect(game.schedule.interfaces.open).toBeNull();
  });
});

describe("loading during a stall", () => {
  const stalledLoad = (alreadyLoaded: number) => {
    const { game } = testGame({ spawnHealers: false });
    const input = new InputQueue();
    const player = game.addPlayer(tile(41, 33), "collector", input);
    giveEggs(player);
    game.cannon.load("red", alreadyLoaded);
    game.tick();
    game.schedule.stall(game.ticks + 1, 2);
    input.push({ type: "interact", target: { kind: "hopper", tile: tile(41, 34) } });
    game.tick();
    return { game, player };
  };

  it("takes the eggs but leaves the count until the stall ends", () => {
    const { game, player } = stalledLoad(2);
    expect(player.inventory.count("red-egg")).toBe(2);
    expect(game.cannon.count("red")).toBe(2);
    expect(game.cannon.ready("red")).toBe(2);
    game.tick();
    expect(game.cannon.count("red")).toBe(2);
    game.tick();
    expect(game.cannon.count("red")).toBe(5);
  });

  it("can't fire a color with none loaded before the stall", () => {
    const { game } = stalledLoad(0);
    expect(game.cannon.ready("red")).toBe(0);
  });

  it("lands before depletions held by the stall, which can leave the count at 0", () => {
    const { game, input } = testGame({ wave: 5, healerControl: { all: { roam: "stay", prefer: ["healer"] } } });
    const by = game.addPlayer(tile(40, 33), "attacker", input);
    game.tick();
    game.healers.spawnIfRoom(game);
    game.healers.list[0]!.position = tile(42, 31);
    game.healers.list[0]!.previousPosition = tile(42, 31);
    game.cannon.load("red", 1);
    game.tick();
    game.schedule.stall(game.ticks + 1, 6);
    game.tick();
    game.cannon.load("red", 1, true);
    game.cannon.fire(game, { by, from: EAST_LAUNCHER, color: "red", at: "healer" });
    game.cannon.fire(game, { by, from: EAST_LAUNCHER, color: "red", at: "healer" });
    expect(game.cannon.count("red")).toBe(1);
    for (let tick = 0; tick < 6; tick++) {
      game.tick();
    }
    expect(game.cannon.count("red")).toBe(0);
  });
});
