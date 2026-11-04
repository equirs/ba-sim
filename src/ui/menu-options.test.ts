import { describe, expect, it } from "vitest";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { itemOptions, menuLabel, menuOptions } from "./menu-options";

describe("menu options", () => {
  it("lists the targets under the pointer above walking to the tile there", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "trap", trap: "east" }], tile(34, 16));
    expect(options.map(menuLabel)).toEqual(["Walk here"]);
    game.traps.east.charges = 0;
    const fix = menuOptions(game, [{ kind: "trap", trap: "east" }], tile(34, 16));
    expect(fix.map(menuLabel)).toEqual(["Fix Broken trap", "Walk here"]);
    expect(fix[1]!.command).toEqual({ type: "walk", target: tile(34, 16) });
  });

  it("takes items from their own tile, newest first", () => {
    const { game } = testGame();
    const pile = tile(30, 20);
    game.ground.add({ kind: "tofu", tile: pile, good: true });
    game.ground.add({ kind: "worms", tile: pile, good: false });
    const options = menuOptions(game, [{ kind: "ground-items", tile: pile }], tile(30, 21));
    expect(options.map(menuLabel)).toEqual(["Take Worms", "Take Tofu", "Walk here"]);
    expect(options[0]!.command).toEqual({
      type: "interact",
      target: { kind: "ground-item", tile: pile, item: "worms" },
    });
  });

  it("offers a fix only for a trap missing charges", () => {
    const { game } = testGame();
    expect(menuOptions(game, [{ kind: "trap", trap: "east" }], null)).toEqual([]);
    game.traps.east.charges = 0;
    expect(menuOptions(game, [{ kind: "trap", trap: "east" }], null).map(menuLabel)).toEqual(["Fix Broken trap"]);
  });
});

describe("menu options with a selected item", () => {
  it("offers using a healer's food on healers only", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "healer", id: 2 }, { kind: "dispenser" }], tile(1, 1), {
      selected: "poisoned-tofu",
    });
    expect(options.map(menuLabel)).toEqual(["Use Poisoned tofu -> Penance Healer"]);
    expect(options[0]!.command).toEqual({
      type: "interact",
      target: { kind: "healer", id: 2, food: "poisoned-tofu" },
    });
  });

  it("offers nothing for an item the sim has no uses for", () => {
    const { game } = testGame();
    expect(menuOptions(game, [{ kind: "healer", id: 2 }], tile(1, 1), { selected: "logs" })).toEqual([]);
  });
});

describe("dispenser menus", () => {
  it("orders the healer dispenser as the game does", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "healer-dispenser" }], tile(35, 15));
    expect(options.map(({ action }) => action)).toEqual([
      "Stock-Up",
      "Take-Vial",
      "Take-Tofu",
      "Take-Worms",
      "Walk here",
      "Examine",
      "Take-Meat",
    ]);
  });

  it("places Take-Meat below Take-Worms when asked", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "healer-dispenser" }], tile(35, 15), { takeMeatBelowWorms: true });
    expect(options.map(({ action }) => action)).toEqual([
      "Stock-Up",
      "Take-Vial",
      "Take-Tofu",
      "Take-Worms",
      "Take-Meat",
      "Walk here",
      "Examine",
    ]);
  });

  it("orders the defender dispenser as the game does", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "dispenser" }], tile(34, 15));
    expect(options.map(({ action }) => action)).toEqual([
      "Stock-Up",
      "Take-Crackers",
      "Take-Tofu",
      "Take-Worms",
      "Walk here",
      "Examine",
    ]);
    expect(options[1]!.command).toEqual({ type: "interact", target: { kind: "dispenser", take: "crackers" } });
  });
});

describe("item options", () => {
  const actions = (item: Parameters<typeof itemOptions>[0][number], shift = false) =>
    itemOptions([item], 0, shift).map(({ action }) => action);

  it("drops defender food on left-click and destroys it on shift-click", () => {
    expect(actions("tofu")).toEqual(["Drop", "Destroy"]);
    expect(actions("tofu", true)).toEqual(["Destroy", "Drop"]);
  });

  it("uses a healer's food on left-click and destroys it on shift-click", () => {
    expect(actions("poisoned-worms")).toEqual(["Use", "Drop", "Destroy"]);
    expect(actions("poisoned-worms", true)).toEqual(["Destroy", "Use", "Drop"]);
  });

  it("uses other items on left-click", () => {
    for (const item of ["vial", "logs", "hammer"] as const) {
      expect(actions(item)).toEqual(["Use", "Drop"]);
      expect(actions(item, true)).toEqual(["Use", "Drop"]);
    }
  });

  it("offers nothing for the horns, whose calls aren't simulated", () => {
    expect(actions("horn")).toEqual([]);
    expect(actions("healer-horn")).toEqual([]);
  });
});
