import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { GameOptions } from "../game-options";
import { HEALER_POISON } from "../health/poison";
import { HEALER_SPRING, sceneObjectOf, sceneryAt } from "../map/scenery";
import { testGame } from "../test-game";
import { tile } from "../tile";
import type { Target } from "../commands/commands";
import type { ItemKind, Vial } from "./items";

const SPRING = tile(26, 14);
const TEAMMATE = { kind: "player", index: 1 } as const;

// a healer holding the vial, with the defender hurt and poisoned beside them
function healerWith(vial: Vial, options: Partial<GameOptions> = {}) {
  const { game } = testGame(options);
  const input = new InputQueue();
  const at = tile(30, 25);
  const healer = game.addPlayer(at, "healer", input);
  healer.inventory.add(vial);
  const { defender } = game;
  defender.position = tile(at.x + 1, at.y);
  defender.health.hitpoints = 10;
  defender.health.poison.poison(HEALER_POISON, game.ticks);
  const operate = (target: Target) => {
    input.push({ type: "interact", target });
    for (let tick = 0; tick < 40 && (tick === 0 || healer.interaction !== null || healer.activity !== null); tick++) {
      game.tick();
    }
  };
  const holds = (kind: ItemKind) => healer.inventory.count(kind) === 1;
  return { game, healer, defender, operate, holds };
}

describe("the healing vial", () => {
  it.each([
    [1, 10],
    [2, 15],
    [3, 20],
    [4, 25],
    [5, 35],
  ])("at healer level %i heals a teammate for %i, cures poison and uses a dose", (healerLevel, amount) => {
    const { healer, defender, operate, holds } = healerWith("vial-4", { healerLevel });
    operate({ kind: "use", item: "vial-4", on: TEAMMATE });
    expect(defender.health.hitpoints).toBe(10 + amount);
    expect(defender.health.poison.active).toBe(false);
    expect(holds("vial-3")).toBe(true);
    expect(healer.appearance.animation?.kind).toBe("use-vial");
  });

  it("heals 10 without the horn", () => {
    const { healer, defender, operate } = healerWith("vial-1");
    healer.inventory.remove("healer-horn");
    operate({ kind: "use", item: "vial-1", on: TEAMMATE });
    expect(defender.health.hitpoints).toBe(20);
  });

  it("stops at full health", () => {
    const { defender, operate } = healerWith("vial-4");
    defender.health.hitpoints = 90;
    operate({ kind: "use", item: "vial-4", on: TEAMMATE });
    expect(defender.health.hitpoints).toBe(99);
  });

  it("does nothing once empty", () => {
    const { game, defender, operate, holds } = healerWith("vial");
    operate({ kind: "use", item: "vial", on: TEAMMATE });
    expect(defender.health.hitpoints).toBe(10);
    expect(holds("vial")).toBe(true);
    expect(game.messages.at(-1)!.text).toBe("Nothing happened; the vial is empty.");
  });

  it("keeps its dose for a teammate at full health", () => {
    const { game, defender, operate, holds } = healerWith("vial-4");
    defender.health.hitpoints = defender.health.maxHitpoints;
    operate({ kind: "use", item: "vial-4", on: TEAMMATE });
    expect(holds("vial-4")).toBe(true);
    expect(game.messages.at(-1)!.text).toBe("That player's hitpoints are full.");
  });

  it("isn't stocked again while a filled one is held", () => {
    const { healer, operate, holds } = healerWith("vial-2");
    operate({ kind: "healer-dispenser" });
    expect(healer.inventory.freeSlots).toBe(0);
    expect(holds("vial-2")).toBe(true);
    expect(holds("vial")).toBe(false);
  });
});

describe("the healer spring", () => {
  it("fills the vial by Take-from or by using the vial on it", () => {
    const { game, healer, operate, holds } = healerWith("vial");
    operate({ kind: "scenery", tile: SPRING, op: "Take-from" });
    expect(holds("vial-4")).toBe(true);
    expect(healer.appearance.animation?.kind).toBe("fill-vial");
    expect(game.messages.at(-1)!.text).toBe("Your vial has been filled.");

    const other = healerWith("vial-2");
    const spring = sceneObjectOf(sceneryAt(game.layout.scenery, SPRING)!);
    expect(spring.name).toBe(HEALER_SPRING);
    other.operate({ kind: "use", item: "vial-2", on: spring });
    expect(other.holds("vial-4")).toBe(true);
    expect(other.game.messages.at(-1)!.text).toBe("You filled the vial.");
  });

  it.each([
    [1, 10],
    [5, 54],
  ])("at healer level %i heals a healer who drinks for %i and cures poison", (healerLevel, amount) => {
    const { healer, operate } = healerWith("vial", { healerLevel });
    healer.health.hitpoints = 10;
    healer.health.poison.poison(HEALER_POISON, 0);
    operate({ kind: "scenery", tile: SPRING, op: "Drink-from" });
    // regen can add 1 on the way
    expect([amount + 10, amount + 11]).toContain(healer.health.hitpoints);
    expect(healer.health.poison.active).toBe(false);
    expect(healer.appearance.animation?.kind).toBe("drink-spring");
  });

  it("refuses other roles", () => {
    const { game, input } = testGame();
    game.defender.health.hitpoints = 10;
    input.push({ type: "interact", target: { kind: "scenery", tile: SPRING, op: "Drink-from" } });
    for (let tick = 0; tick < 40 && (tick === 0 || game.defender.interaction !== null); tick++) {
      game.tick();
    }
    expect(game.defender.health.hitpoints).toBeLessThan(12);
    expect(game.messages.at(-1)!.text).toContain("You must be the healer");
  });
});
