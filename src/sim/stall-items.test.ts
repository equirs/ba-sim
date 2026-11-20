import { describe, expect, it } from "vitest";
import { InputQueue } from "./controller";
import type { Command } from "./commands";
import type { ItemKind } from "./items";
import { Clicks } from "./scripting/clicks";
import { stallClicks } from "./scripting/stall-clicks";
import { testGame } from "./test-game";
import { tile } from "./tile";

function main() {
  const { game } = testGame();
  const input = new InputQueue();
  const player = game.addPlayer(tile(24, 46), "attacker", input, { scroller: true });
  const slot = (kind: ItemKind) => player.inventory.slots.indexOf(kind);
  // returns the length of the stall the clicks start
  const stallFrom = (...commands: Command[]) => {
    commands.forEach((command) => input.push(command));
    game.tick();
    return game.schedule.stallEndsOn - game.ticks;
  };
  return { game, input, player, slot, stallFrom };
}

describe("stall items", () => {
  it("go in the scroller's inventory with the scroll, but not the 2nd attacker's", () => {
    const { game, player } = main();
    const kit: ItemKind[] = ["shrink-me-quick", "nuffs-certificate", "book-of-egg", "herblore-cape", "ba-scroll"];
    expect(player.inventory.slots).toEqual(expect.arrayContaining(kit));
    const second = game.addPlayer(tile(25, 46), "attacker", new InputQueue());
    expect(second.inventory.slots.filter((kind) => kind !== null && kit.includes(kind))).toEqual([]);
  });

  it("stall for the shrink's 3 ticks, the certificate's 2 and the book's 6, keeping each item", () => {
    const drink = main();
    expect(drink.stallFrom({ type: "drink", slot: drink.slot("shrink-me-quick") })).toBe(3);
    const study = main();
    expect(study.stallFrom({ type: "study", slot: study.slot("nuffs-certificate") })).toBe(2);
    const preach = main();
    expect(preach.stallFrom({ type: "preach", slot: preach.slot("book-of-egg") })).toBe(6);
    expect(drink.player.inventory.count("shrink-me-quick")).toBe(1);
    expect(drink.player.animation).toEqual({ kind: "shrink", tick: drink.game.ticks });
  });

  it("plays the worn cape's emote, with a cape worn on the same tick first", () => {
    const { player, slot, stallFrom } = main();
    expect(stallFrom({ type: "wield", slot: slot("herblore-cape") }, { type: "cape-emote" })).toBe(14);
    expect(player.equipment.get("cape")?.kind).toBe("herblore-cape");
    expect(player.inventory.count("infernal-max-cape")).toBe(1);
    expect(player.animation?.kind).toBe("skillcape");
  });

  it("plays no emote for another cape's abstract stall", () => {
    const { player, stallFrom } = main();
    expect(stallFrom({ type: "stall", stall: "crafting-cape" })).toBe(13);
    expect(player.animation).toBeNull();
  });

  it("refuses the Skill Cape emote without a cape worn", () => {
    const { game, input, player } = main();
    input.push({ type: "remove", slot: "cape" });
    game.tick();
    input.push({ type: "cape-emote" });
    game.tick();
    expect(game.schedule.isStalled(game.ticks)).toBe(false);
    expect(game.messages.filter(({ to }) => to === player).map(({ text }) => text)).toEqual([
      "You need to be wearing a skillcape in order to perform that emote.",
    ]);
  });

  it("answers a read of the scroll with a message", () => {
    const { game, input, player, slot } = main();
    input.push({ type: "read", slot: slot("ba-scroll") });
    game.tick();
    expect(game.messages.filter(({ to }) => to === player).map(({ text }) => text)).toEqual(["We're in a simulation."]);
  });

  it("go through the carried item for a script's stall, and as is without one", () => {
    const { player, slot } = main();
    const clicks = new Clicks(player);
    expect(stallClicks(player, clicks, "herblore-cape")).toEqual([
      { type: "wield", slot: slot("herblore-cape") },
      { type: "cape-emote" },
    ]);
    expect(stallClicks(player, clicks, "shrink")).toEqual([{ type: "drink", slot: slot("shrink-me-quick") }]);
    expect(stallClicks(player, clicks, "crafting-cape")).toEqual([{ type: "stall", stall: "crafting-cape" }]);
  });
});
