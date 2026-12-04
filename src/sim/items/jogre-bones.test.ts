import { describe, expect, it } from "vitest";
import type { Command } from "../commands/commands";
import type { ItemKind } from "./items";
import { waveSeconds, waveTick } from "../wave/schedule";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";

const WEST_LAUNCHER: Command = { type: "interact", target: { kind: "launcher", tile: tile(21, 34) } };

function kitGame(at: Tile) {
  const setup = testGame({ wave: 3, bonesKit: true });
  setup.game.defender.position = at;
  const use = (item: ItemKind, on: ItemKind): Command => {
    const { slots } = setup.game.defender.inventory;
    return { type: "use-item", from: slots.indexOf(item), to: slots.indexOf(on) };
  };
  return { ...setup, use };
}

const bonesOnFloor = (game: ReturnType<typeof testGame>["game"]) =>
  game.ground.all().filter((item) => item.kind === "jogre-bones");

describe("jogre bones step", () => {
  it("puts the kit in the second and third rows' first two slots", () => {
    const { slots } = kitGame(tile(45, 36)).game.defender.inventory;
    expect([slots[4], slots[5], slots[8], slots[9]]).toEqual([
      "kebbit-claws",
      "jogre-bones",
      "black-dhide-vambraces",
      "tinderbox",
    ]);
  });

  // runs west along y = 36, claws 2 ticks before the tinderbox as in the footage
  function burnWhileRunning() {
    const setup = kitGame(tile(45, 36));
    const { game, input, use } = setup;
    input.push({ type: "walk", target: tile(25, 36) });
    input.push(use("kebbit-claws", "black-dhide-vambraces"));
    game.tick();
    game.tick();
    input.push(use("tinderbox", "jogre-bones"));
    game.tick();
    return setup;
  }

  it("steps a running player off the burn tile before their run, for 3 tiles in the tick", () => {
    const { game } = burnWhileRunning();
    expect(game.defender.position).toEqual(tile(38, 36));
    expect(bonesOnFloor(game).map((item) => item.tile)).toEqual([tile(41, 36)]);
    expect(game.defender.inventory.count("jogre-bones")).toBe(0);
  });

  it("burns the bones up on the next tick and ends the path after that tick's run", () => {
    const { game } = burnWhileRunning();
    game.tick();
    expect(bonesOnFloor(game)).toEqual([]);
    expect(game.defender.position).toEqual(tile(36, 36));
    game.tick();
    expect(game.defender.position).toEqual(tile(36, 36));
  });

  it("keeps a path clicked on the tick after the burn", () => {
    const { game, input } = burnWhileRunning();
    input.push({ type: "walk", target: tile(25, 36) });
    game.tick();
    game.tick();
    expect(game.defender.position).toEqual(tile(34, 36));
  });

  it("does nothing without the kebbit claws manip", () => {
    const { game, input, use } = kitGame(tile(45, 36));
    input.push(use("tinderbox", "jogre-bones"));
    game.tick();
    expect(game.defender.position).toEqual(tile(45, 36));
    expect(game.defender.inventory.count("jogre-bones")).toBe(1);
    expect(game.messages.at(-1)!.text).toBe("Nothing interesting happens.");
  });

  it("lights only on the second tick of the claws timer, which more claws don't restart", () => {
    const { game, input, use } = kitGame(tile(45, 36));
    input.push(use("kebbit-claws", "black-dhide-vambraces"));
    game.tick();
    input.push(use("kebbit-claws", "black-dhide-vambraces"));
    game.tick();
    input.push(use("tinderbox", "jogre-bones"));
    game.tick();
    expect(bonesOnFloor(game)).toHaveLength(1);
  });

  it("doesn't light a tick early", () => {
    const { game, input, use } = kitGame(tile(45, 36));
    input.push(use("kebbit-claws", "black-dhide-vambraces"));
    game.tick();
    input.push(use("tinderbox", "jogre-bones"));
    game.tick();
    expect(bonesOnFloor(game)).toEqual([]);
  });

  // footage: a repair clicked at 24.0 from north of the trap reaches the west launcher at 35.4 and opens it at 36.6,
  // or at 34.8 and 36.0 with claws at 28.8, the tinderbox at 30.0 and the launcher clicked again at 31.2
  function launcherOpensAt(from: Tile, bones: boolean): number {
    const { game, input, use } = kitGame(from);
    game.traps.east.charges = 0;
    game.defender.inventory.add("logs");
    game.ticks = waveTick(24.0);
    input.push({ type: "interact", target: { kind: "trap", trap: "east" } });
    const clicks = new Map<number, Command>(
      bones
        ? [
            [waveTick(28.8), use("kebbit-claws", "black-dhide-vambraces")],
            [waveTick(30.0), use("tinderbox", "jogre-bones")],
            [waveTick(31.2), WEST_LAUNCHER],
          ]
        : [],
    );
    let clicked = false;
    while (game.defender.launcher === null && game.ticks < waveTick(40.0)) {
      if (!clicked && game.defender.activity === null && game.traps.east.charges === 2) {
        input.push(WEST_LAUNCHER);
        clicked = true;
      }
      const click = clicks.get(game.ticks);
      if (click !== undefined) {
        input.push(click);
      }
      game.tick();
    }
    return waveSeconds(game.ticks);
  }

  it("opens the west launcher a tick sooner after a repair from north of the trap", () => {
    expect(launcherOpensAt(tile(45, 35), false)).toBeCloseTo(36.6);
    expect(launcherOpensAt(tile(45, 35), true)).toBeCloseTo(36.0);
  });

  it("gains nothing on the path south of the platforms", () => {
    expect(launcherOpensAt(tile(45, 33), true)).toBeCloseTo(36.6);
  });
});
