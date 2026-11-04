import { describe, expect, it } from "vitest";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { menuLabel, menuOptions } from "./menu-options";

describe("menu options", () => {
  it("lists the targets under the pointer above walking to the tile there", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "dispenser" }], tile(34, 16));
    expect(options.map(menuLabel)).toEqual(["Stock-Up Defender item machine", "Walk here"]);
    expect(options[1]!.command).toEqual({ type: "walk", target: tile(34, 16) });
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

describe("menuOptions with a selected food", () => {
  it("offersUsingItOnHealersOnly", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "healer", id: 2 }, { kind: "dispenser" }], null, "poisoned-tofu");
    expect(options.map(menuLabel)).toEqual(["Use Poisoned tofu -> Penance Healer"]);
    expect(options[0]!.command).toEqual({
      type: "interact",
      target: { kind: "healer", id: 2, food: "poisoned-tofu" },
    });
  });

  it("listsTheHealerDispenserOptionsWithoutOne", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "healer-dispenser" }], null);
    expect(options.map(({ action }) => action)).toEqual(["Stock-Up", "Take-Tofu", "Take-Worms", "Take-Meat"]);
  });
});
