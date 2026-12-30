import { describe, expect, it } from "vitest";
import { tileTargets } from "../../render/click-targets";
import { menuLabel, menuOptions } from "../../ui/menus/menu-options";
import { arenaLayout } from "../arena-layout";
import { operableTiles } from "../commands/target-tiles";
import { tilesAroundObject } from "../player/reach";
import { testGame } from "../test-game";
import { sameTile, tile } from "../tile";
import { HORN, LADDER, sceneObjectOf, sceneryAt } from "./scenery";

const MUSHROOM = tile(36, 17);

describe("scenery ops", () => {
  it("lists wave 10's craters and mushrooms only in wave 10", () => {
    expect(sceneryAt(arenaLayout(10).scenery, MUSHROOM)?.name).toBe("Petrified mushroom");
    expect(sceneryAt(arenaLayout(9).scenery, MUSHROOM)).toBeUndefined();
    expect(sceneryAt(arenaLayout(9).scenery, tile(49, 20))?.name).toBe("Horn of glory");
  });

  it("offers the ops above walking, on every tile a bigger object covers", () => {
    const { game } = testGame({ wave: 10 });
    const crater = tileTargets(game, tile(46, 41), game.defender);
    const options = menuOptions(game, crater, tile(46, 41));
    expect(options.map(menuLabel)).toEqual(["Dunk Lava crater", "Walk here", "Examine Lava crater"]);
    expect(options[0]!.command).toEqual({
      type: "interact",
      target: { kind: "scenery", tile: tile(45, 40), op: "Dunk" },
    });
  });

  it("offers to climb the ladder in every wave", () => {
    for (const wave of [1, 10]) {
      const { game } = testGame({ wave });
      const options = menuOptions(game, tileTargets(game, LADDER.tile, game.defender), LADDER.tile);
      expect(options.map(menuLabel)).toEqual(["Climb-up Ladder", "Walk here", "Examine Ladder"]);
    }
  });

  it.each([
    [HORN, tile(51, 20)],
    [LADDER, tile(21, 17)],
  ])("operates $name from one tile, as items used on it do", (object, from) => {
    const { game } = testGame({ wave: 1 });
    expect(operableTiles(game, { kind: "scenery", tile: object.tile, op: object.ops[0]! })).toEqual([from]);
    expect(operableTiles(game, { kind: "use", item: "hammer", on: sceneObjectOf(object) })).toEqual([from]);
  });

  it("walks beside the object, then shows a message once the arrive delay passes", () => {
    const { game, input } = testGame({ wave: 10 });
    const player = game.defender;
    input.push({ type: "interact", target: { kind: "scenery", tile: MUSHROOM, op: "Get-Spikes" } });
    const header = game.messages.length;
    for (let ticks = 0; ticks < 20 && game.messages.length === header; ticks++) {
      game.tick();
    }
    const around = tilesAroundObject(game.map, sceneryAt(game.layout.scenery, MUSHROOM)!);
    expect(around.some((t) => sameTile(t, player.position))).toBe(true);
    expect(game.messages.at(-1)?.text).toBe("Get-Spikes petrified mushroom: not in the sim yet.");
    expect(player.interaction).toBeNull();
  });
});
