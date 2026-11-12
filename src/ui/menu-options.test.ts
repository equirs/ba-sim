import { describe, expect, it } from "vitest";
import { inventoryCall } from "../sim/items";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { itemOptions } from "./item-options";
import type { AttackOption } from "./target-lines";
import { castOptions, menuLabel, menuOptions, selectedItemText, selectedSpellText } from "./menu-options";

describe("menu options", () => {
  it("lists the targets under the pointer above walking to the tile there", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "trap", trap: "east" }], tile(34, 16));
    expect(options.map(menuLabel)).toEqual(["Walk here", "Examine Runner trap"]);
    game.traps.east.charges = 0;
    const fix = menuOptions(game, [{ kind: "trap", trap: "east" }], tile(34, 16));
    expect(fix.map(menuLabel)).toEqual(["Fix Broken trap", "Walk here", "Examine Broken trap"]);
    expect(fix[1]!.command).toEqual({ type: "walk", target: tile(34, 16) });
  });

  it("takes items from their own tile, newest first", () => {
    const { game } = testGame();
    const pile = tile(30, 20);
    game.ground.add({ kind: "tofu", tile: pile, good: true });
    game.ground.add({ kind: "worms", tile: pile, good: false });
    const options = menuOptions(game, [{ kind: "ground-items", tile: pile }], tile(30, 21));
    expect(options.map(menuLabel)).toEqual(["Take Worms", "Take Tofu", "Walk here", "Examine Worms", "Examine Tofu"]);
    expect(options[0]!.command).toEqual({
      type: "interact",
      target: { kind: "ground-item", tile: pile, item: "worms" },
    });
  });

  it("offers a fix only for a trap missing charges", () => {
    const { game } = testGame();
    const actions = () => menuOptions(game, [{ kind: "trap", trap: "east" }], null).map(({ action }) => action);
    expect(actions()).toEqual(["Examine"]);
    game.traps.east.charges = 0;
    expect(actions()).toEqual(["Fix", "Examine"]);
  });
});

describe("attacker and collector menus", () => {
  it("offers Attack on a fighter", () => {
    const { game } = testGame({ spawnCombatNpcs: true });
    const [option] = menuOptions(game, [{ kind: "fighter", id: 2 }], tile(30, 30));
    expect(menuLabel(option!)).toContain("Attack");
    expect(option!.command).toEqual({ type: "interact", target: { kind: "attack", npc: "fighter", id: 2 } });
  });

  it("offers Take-Arrows on the attacker item machine", () => {
    const { game } = testGame();
    const [option] = menuOptions(game, [{ kind: "attacker-dispenser" }], tile(33, 14));
    expect(menuLabel(option!)).toContain("Take-Arrows");
  });

  it("offers Empty on the collection bag", () => {
    const [option] = itemOptions(["collection-bag"], 0, false);
    expect(option!.command).toEqual({ type: "empty-bag" });
  });
});

describe("the inventory's called item", () => {
  it("leaves out eggs", () => {
    expect(inventoryCall("red-egg")).toBeNull();
    expect(inventoryCall("tofu")).toBe("tofu");
    expect(inventoryCall(null)).toBeNull();
  });
});

describe("ground item menus", () => {
  const pile = tile(30, 20);
  const eggs = () => {
    const { game } = testGame();
    for (const kind of ["red-egg", "red-egg", "blue-egg"] as const) {
      game.ground.add({ kind, tile: pile, good: false });
    }
    return game;
  };
  const takes = (context: Parameters<typeof menuOptions>[3]) =>
    menuOptions(eggs(), [{ kind: "ground-items", tile: pile }], pile, context).filter(
      ({ action }) => action === "Take",
    );

  it("lists each item without the setting", () => {
    expect(takes({}).map(menuLabel)).toEqual(["Take Blue egg", "Take Red egg", "Take Red egg"]);
  });

  it("collapses duplicates, keeping the newest's place", () => {
    expect(takes({ collapseGroundItems: true }).map(menuLabel)).toEqual(["Take Blue egg", "Take Red egg x 2"]);
  });

  it("colors only the called egg, in BA Minigame's color", () => {
    const colors = takes({ collapseGroundItems: true, calledEgg: "red-egg" }).map(({ target }) => target!.color);
    expect(colors).toEqual([undefined, "#ff2323"]);
  });

  it("colors nothing for a call that isn't an egg", () => {
    expect(takes({ calledEgg: "tofu" }).every(({ target }) => target!.color === undefined)).toBe(true);
  });
});

describe("menu options with a selected item", () => {
  it("feeds a healer its food and lists other targets without a walk", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "healer", id: 2 }, { kind: "dispenser" }], tile(1, 1), {
      selected: "poisoned-tofu",
    });
    expect(options.map(menuLabel)).toEqual([
      "Use Poisoned tofu -> Penance Healer",
      "Use Poisoned tofu -> Defender item machine",
    ]);
    expect(options[0]!.command).toEqual({
      type: "interact",
      target: { kind: "healer", id: 2, food: "poisoned-tofu" },
    });
    expect(options[1]!.command).toEqual({
      type: "interact",
      target: { kind: "use", item: "poisoned-tofu", on: { kind: "dispenser" } },
    });
  });

  it("uses other items on a healer without feeding it", () => {
    const { game } = testGame();
    const [option] = menuOptions(game, [{ kind: "healer", id: 2 }], tile(1, 1), { selected: "logs" });
    expect(option!.command).toEqual({
      type: "interact",
      target: { kind: "use", item: "logs", on: { kind: "healer", id: 2 } },
    });
  });

  it("names players, runners, scenery and each item in a pile", () => {
    const { game } = testGame();
    const pile = tile(30, 20);
    game.ground.add({ kind: "tofu", tile: pile, good: true });
    game.ground.add({ kind: "worms", tile: pile, good: false });
    const options = menuOptions(
      game,
      [
        { kind: "player", index: 0 },
        { kind: "runner", id: 1 },
        { kind: "object", id: 20150, name: "Healer spring", tile: tile(1, 1), width: 1, height: 1 },
        { kind: "ground-items", tile: pile },
      ],
      tile(1, 1),
      { selected: "vial" },
    );
    expect(options.map(menuLabel)).toEqual([
      "Use Healing vial -> Defender  (level-126)",
      "Use Healing vial -> Penance Runner",
      "Use Healing vial -> Healer spring",
      "Use Healing vial -> Worms",
      "Use Healing vial -> Tofu",
    ]);
    expect(options.map(({ target }) => target?.kind)).toEqual(["player", "npc", "object", "item", "item"]);
  });

  it("writes the selected item with nothing to use it on", () => {
    expect(menuLabel(selectedItemText("poisoned-meat"))).toBe("Use Poisoned meat ->");
  });
});

describe("item options with a selected item", () => {
  const slots = ["poisoned-tofu", "vial", null, "horn"] as const;

  it("uses it on other items, including the horn", () => {
    expect(itemOptions(slots, 1, false, { slot: 0 }).map(menuLabel)).toEqual(["Use Poisoned tofu -> Healing vial"]);
    expect(itemOptions(slots, 3, false, { slot: 0 }).map(menuLabel)).toEqual(["Use Poisoned tofu -> Defender horn"]);
    expect(itemOptions(slots, 3, false, { slot: 0 })[0]!.command).toEqual({ type: "use-item", from: 0, to: 3 });
  });

  it("offers nothing on itself or an empty slot", () => {
    expect(itemOptions(slots, 0, false, { slot: 0 })).toEqual([]);
    expect(itemOptions(slots, 2, false, { slot: 0 })).toEqual([]);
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
    expect(actions("tofu")).toEqual(["Drop", "Destroy", "Examine"]);
    expect(actions("tofu", true)).toEqual(["Destroy", "Drop", "Examine"]);
  });

  it("uses a healer's food on left-click and destroys it on shift-click, with no Drop", () => {
    expect(actions("poisoned-worms")).toEqual(["Use", "Destroy", "Examine"]);
    expect(actions("poisoned-worms", true)).toEqual(["Destroy", "Use", "Examine"]);
  });

  it("offers Destroy in place of Drop on the vial", () => {
    expect(actions("vial")).toEqual(["Use", "Destroy", "Examine"]);
    expect(actions("vial", true)).toEqual(["Use", "Destroy", "Examine"]);
  });

  it("uses other items on left-click", () => {
    for (const item of ["logs", "hammer"] as const) {
      expect(actions(item)).toEqual(["Use", "Drop", "Examine"]);
      expect(actions(item, true)).toEqual(["Use", "Drop", "Examine"]);
    }
  });

  it("offers each horn's calls, then Medic and Drop, as the cache lists them", () => {
    expect(actions("horn")).toEqual(["Tell-tofu", "Tell-worms", "Tell-meat", "Medic", "Drop", "Examine"]);
    expect(actions("attacker-horn")).toEqual(["Tell-red", "Tell-green", "Tell-blue", "Medic", "Drop", "Examine"]);
    expect(actions("collector-horn")).toEqual([
      "Tell-controlled",
      "Tell-accurate",
      "Tell-aggressive",
      "Tell-defensive",
      "Medic",
      "Examine",
    ]);
  });

  it("examines the item by name", () => {
    expect(itemOptions(["tofu"], 0, false).at(-1)!.command).toEqual({ type: "examine", kind: "item", name: "Tofu" });
  });
});

describe("casting on an item", () => {
  it("writes the line as the client does, and queues the cast", () => {
    const [option] = castOptions(["healer-horn"], 0, "high");
    expect(menuLabel(option!)).toBe("Cast High Level Alchemy -> Healer horn");
    expect(option?.command).toEqual({ type: "alch", spell: "high", slot: 0 });
  });

  it("offers nothing on an empty slot", () => {
    expect(castOptions([null], 0, "low")).toEqual([]);
  });

  it("shows the spell in the mouseover text with nothing to cast it on", () => {
    expect(menuLabel(selectedSpellText("low"))).toBe("Cast Low Level Alchemy ->");
  });
});

describe("actor menus", () => {
  it("names the top player in Walk here and lists their options below it", () => {
    const { game, input } = testGame();
    game.addPlayer(tile(31, 30), "collector", input);
    const players = [
      { kind: "player", index: 0 },
      { kind: "player", index: 1 },
    ] as const;
    const options = menuOptions(game, players, tile(30, 30));
    expect(options.map(menuLabel)).toEqual([
      "Walk here Defender  (level-126)",
      "Follow Defender  (level-126)",
      "Trade with Defender  (level-126)",
      "Follow Collector  (level-126)",
      "Trade with Collector  (level-126)",
    ]);
    expect(options[0]!.command).toEqual({ type: "walk", target: tile(30, 30) });
    expect(options[0]!.target).toMatchObject({ kind: "player", suffix: [{ color: "#ffff00" }] });
  });

  it("examines penance and scenery below Walk here", () => {
    const { game } = testGame();
    const scenery = {
      kind: "object",
      id: 20150,
      name: "Healer spring",
      tile: tile(1, 1),
      width: 1,
      height: 1,
    } as const;
    const options = menuOptions(game, [{ kind: "runner", id: 1 }, scenery], tile(1, 1));
    expect(options.map(menuLabel)).toEqual(["Walk here", "Examine Penance Runner", "Examine Healer spring"]);
    expect(options[1]!.command).toEqual({ type: "examine", kind: "npc", name: "Penance Runner" });
  });

  it("places Attack by the setting", () => {
    const { game } = testGame({ spawnCombatNpcs: true });
    const actions = (attackOption: AttackOption) =>
      menuOptions(game, [{ kind: "fighter", id: 2 }], tile(30, 30), { attackOption }).map(({ action }) => action);
    expect(actions("left-click")).toEqual(["Attack", "Walk here", "Examine"]);
    expect(actions("right-click")).toEqual(["Walk here", "Examine", "Attack"]);
    expect(actions("hidden")).toEqual(["Walk here", "Examine"]);
  });

  it("leaves only Examine on targets the role doesn't operate", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "egg-hopper", tile: tile(21, 34) }], tile(21, 33), {
      canOperate: () => false,
    });
    expect(options.map(menuLabel)).toEqual(["Walk here", "Examine Egg hopper"]);
  });
});
