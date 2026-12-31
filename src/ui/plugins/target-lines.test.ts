import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { menuLabel, menuOptions } from "../menus/menu-options";
import type { AttackOption } from "./target-lines";

describe("actor menus", () => {
  it("names the top player in Walk here and lists their options below it", () => {
    const { game, input } = testGame();
    game.addPlayer(tile(31, 30), "collector", input);
    const players = [
      { kind: "player", index: 1 },
      { kind: "player", index: 0 },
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

  it("shoots the launcher but only examines the NPC on it", () => {
    const { game } = testGame();
    const at = tile(21, 34);
    const npc = { kind: "launcher-npc", tile: at } as const;
    const options = menuOptions(game, [npc, { kind: "launcher", tile: at }], at);
    expect(options.map(menuLabel)).toEqual([
      "Shoot Egg launcher",
      "Walk here",
      "Examine Egg launcher",
      "Examine Egg launcher",
    ]);
    expect(options.slice(2).map(({ target }) => target?.kind)).toEqual(["npc", "object"]);
    expect(menuOptions(game, [npc], at).map(menuLabel)).toEqual(["Walk here", "Examine Egg launcher"]);
    expect(menuOptions(game, [npc], at, { selected: "hammer" })).toEqual([]);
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
    const options = menuOptions(game, [{ kind: "hopper", tile: tile(21, 34) }], tile(21, 33), {
      canOperate: () => false,
    });
    expect(options.map(menuLabel)).toEqual(["Walk here", "Examine Egg hopper"]);
  });
});

describe("use lines", () => {
  it("uses it on the machines and penance that only take clicks otherwise", () => {
    const { game } = testGame();
    const targets = [
      { kind: "fighter", id: 1 },
      { kind: "hopper", tile: tile(22, 34) },
      { kind: "converter" },
      { kind: "attacker-dispenser" },
    ] as const;
    expect(menuOptions(game, targets, tile(1, 1), { selected: "vial" }).map(menuLabel)).toEqual([
      "Use Healing vial -> Penance Fighter  (level-30)",
      "Use Healing vial -> Egg hopper",
      "Use Healing vial -> Collector Converter",
      "Use Healing vial -> Attacker item machine",
    ]);
  });
});

describe("combat levels", () => {
  it("follow a fighter's name, two spaces after it, in green for a maxed viewer", () => {
    const { game } = testGame({ spawnCombatNpcs: true, wave: 10 });
    const options = menuOptions(game, [{ kind: "fighter", id: 1 }], tile(30, 30), { attackOption: "left-click" });
    expect(options.map(menuLabel)).toEqual([
      "Attack Penance Fighter  (level-61)",
      "Walk here",
      "Examine Penance Fighter  (level-61)",
    ]);
    expect(options[0]!.target!.suffix).toEqual([{ text: " (level-61)", color: "#00ff00" }]);
    expect(options[2]!.command).toEqual({ type: "examine", kind: "npc", name: "Penance Fighter" });
  });
});
