import { describe, expect, it } from "vitest";
import { DEFENDER_DISPENSER, EAST_TRAP } from "./arena-layout";
import { testGame } from "./test-game";
import { tile } from "./tile";

describe("dispenser", () => {
  it("hands over food the tick it's operated, when already standing there", () => {
    const { game, input } = testGame();
    game.defender.position = DEFENDER_DISPENSER;
    input.push({ type: "interact", target: { kind: "dispenser" } });
    game.tick();
    expect(game.defender.inventory.count("tofu")).toBe(9);
    expect(game.defender.inventory.count("crackers")).toBe(9);
    expect(game.defender.inventory.count("worms")).toBe(9);
  });

  it("fills only free slots, with crackers, tofu and worms in turn", () => {
    const { game, input } = testGame();
    game.defender.position = DEFENDER_DISPENSER;
    game.defender.inventory.add("worms");
    game.defender.inventory.add("worms");
    input.push({ type: "interact", target: { kind: "dispenser" } });
    game.tick();
    expect(game.defender.inventory.slots.slice(0, 7)).toEqual(["horn", "worms", "worms", "crackers", "tofu", "worms", "crackers"]);
    expect(game.defender.inventory.freeSlots).toBe(0);
  });

  it("stocks at 1.8s from a click at 0.0, as in world record footage", () => {
    const { game, input } = testGame();
    input.push({ type: "interact", target: { kind: "dispenser" } });
    game.tick();
    expect(game.defender.position).toEqual(DEFENDER_DISPENSER);
    game.tick();
    expect(game.defender.inventory.count("tofu")).toBe(0);
    game.tick();
    expect(game.ticks * 0.6).toBeCloseTo(1.8);
    expect(game.defender.inventory.count("tofu")).toBe(9);
    // a click once the food is there moves the player on the next tick (2.4s)
    input.push({ type: "walk", target: tile(34, 25) });
    game.tick();
    expect(game.defender.position).toEqual(tile(34, 17));
  });

});

describe("food", () => {
  it("drops before moving, onto the true tile it was clicked from, marked by the call", () => {
    const { game, input } = testGame();
    game.defender.inventory.add(game.call);
    input.push({ type: "walk", target: tile(33, 20) });
    input.push({ type: "drop", slot: 1 });
    game.tick();
    expect(game.defender.position).toEqual(tile(33, 18));
    expect(game.ground.at(tile(33, 16))).toEqual([{ kind: game.call, tile: tile(33, 16), good: true }]);
  });

  it("is destroyed on the next tick from the first slot holding that food", () => {
    const { game, input } = testGame();
    game.defender.inventory.add("tofu");
    game.defender.inventory.add("worms");
    game.defender.inventory.add("tofu");
    input.push({ type: "destroy", slot: 3 });
    input.push({ type: "destroy", slot: 3 });
    game.tick();
    expect(game.defender.inventory.slots.slice(1, 4)).toEqual([null, "worms", null]);
    expect(game.ground.at(game.defender.position)).toEqual([]);
  });

  it("is picked up on the same tick when standing on it", () => {
    const { game, input } = testGame();
    game.ground.add({ kind: "tofu", tile: game.defender.position, good: true });
    input.push({ type: "interact", target: { kind: "ground-item", tile: game.defender.position, item: "tofu" } });
    game.tick();
    expect(game.defender.inventory.count("tofu")).toBe(1);
  });

  it("is picked up from an adjacent tile during an emote stall, without moving", () => {
    const { game, input } = testGame();
    const food = tile(34, 16);
    game.ground.add({ kind: "worms", tile: food, good: false });
    input.push({ type: "interact", target: { kind: "ground-item", tile: food, item: "worms" } });
    input.push({ type: "emote" });
    game.tick();
    expect(game.defender.inventory.count("worms")).toBe(1);
    expect(game.defender.position).toEqual(tile(33, 16));
  });

  it("needs a step onto an adjacent tile without the emote", () => {
    const { game, input } = testGame();
    const food = tile(34, 16);
    game.ground.add({ kind: "worms", tile: food, good: false });
    input.push({ type: "interact", target: { kind: "ground-item", tile: food, item: "worms" } });
    game.tick();
    expect(game.defender.position).toEqual(food);
    expect(game.defender.inventory.count("worms")).toBe(0);
    game.tick();
    expect(game.defender.inventory.count("worms")).toBe(1);
  });
});

describe("trap repair", () => {
  function brokenTrapGame() {
    const setup = testGame();
    setup.game.traps.east.charges = 0;
    setup.game.defender.position = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
    setup.game.defender.inventory.add("logs");
    return setup;
  }

  // as in a POV: a walk landing next to the trap at 44.4 and a repair clicked then starts at 45.6, done at 48.0
  it("starts a repair clicked right after arriving a tick late", () => {
    const { game, input } = brokenTrapGame();
    game.defender.position = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 1);
    input.push({ type: "walk", target: tile(EAST_TRAP.x + 1, EAST_TRAP.y) });
    game.tick();
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.activity).toBeNull();
    game.tick();
    expect(game.defender.activity).toEqual({ kind: "repair", trap: game.traps.east, finishesOn: 7 });
  });

  it("starts a repair clicked from a tile away 2 ticks after arriving", () => {
    const { game, input } = brokenTrapGame();
    game.defender.position = tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1);
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.position).not.toEqual(tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1));
    game.tick();
    expect(game.defender.activity).toBeNull();
    game.tick();
    expect(game.defender.activity).not.toBeNull();
  });

  it("charges the trap and frees the player 4 ticks after starting", () => {
    const { game, input } = brokenTrapGame();
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.activity).toEqual({ kind: "repair", trap: game.traps.east, finishesOn: 5 });
    game.tick();
    game.tick();
    input.push({ type: "walk", target: tile(45, 40) });
    game.tick();
    expect(game.defender.position).toEqual(tile(45, 35));
    expect(game.traps.east.charges).toBe(0);
    input.push({ type: "walk", target: tile(45, 40) });
    game.tick();
    expect(game.traps.east.charges).toBe(2);
    expect(game.defender.inventory.count("logs")).toBe(0);
    expect(game.defender.position).toEqual(tile(45, 37));
  });

  it("needs logs", () => {
    const { game, input } = brokenTrapGame();
    game.defender.inventory.remove("logs");
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.defender.activity).toBeNull();
    expect(game.messages.at(-1)?.text).toBe("You need some logs to fix the trap.");
  });

  it("needs a hammer when none is equipped", () => {
    const { game, input } = testGame({ hammerEquipped: false });
    game.traps.east.charges = 1;
    game.defender.position = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
    game.defender.inventory.add("logs");
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    game.tick();
    expect(game.messages.at(-1)?.text).toBe("You need a hammer to fix the trap.");
  });
});
