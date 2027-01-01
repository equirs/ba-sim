import { describe, expect, it } from "vitest";
import { combatLevels } from "../combat/rolls";
import { boostingPotions, DIVINE_TICKS } from "./potions";
import { InputQueue } from "../controller";
import type { ItemKind } from "./items";
import { testGame } from "../test-game";
import { tile } from "../tile";

function attacker(attackersPotted = false) {
  const { game } = testGame({ attackersPotted });
  const input = new InputQueue();
  const player = game.addPlayer(tile(24, 46), "attacker", input);
  // drinks, then waits out the potion delay
  const drink = (kind: ItemKind, wait = 3) => {
    input.push({ type: "drink", slot: player.inventory.slots.indexOf(kind) });
    for (let i = 0; i < wait; i++) {
      game.tick();
    }
  };
  return { game, player, drink };
}

describe("divine potions", () => {
  it("boost the drinker's levels for 10 hitpoints and leave the next dose", () => {
    const { game, player, drink } = attacker();
    drink("divine-super-combat-4");
    expect(combatLevels(boostingPotions(player, game.ticks))).toEqual({
      attack: 118,
      strength: 118,
      defence: 118,
      ranged: 99,
    });
    expect(player.health.hitpoints).toBe(89);
    expect(player.inventory.count("divine-super-combat-3")).toBe(1);
    expect(player.appearance.animation?.kind).toBe("drink");
    expect(player.appearance.graphic?.kind).toBe("divine-potion");
    drink("divine-ranging-4");
    expect(combatLevels(boostingPotions(player, game.ticks)).ranged).toBe(112);
  });

  it("wait 3 ticks between drinks", () => {
    const { game, player, drink } = attacker();
    drink("divine-super-combat-4", 1);
    drink("divine-ranging-4", 2);
    expect([...player.drunkOn.keys()]).toEqual(["divine-super-combat"]);
    drink("divine-ranging-4", 1);
    expect([...player.drunkOn.keys()]).toEqual(["divine-super-combat", "divine-ranging"]);
    expect(game.messages.map(({ text }) => text).filter((text) => text.startsWith("You "))).toEqual([
      "You drink some of your divine super combat potion.",
      "You have 3 doses of potion left.",
      "You drink some of your divine ranging potion.",
      "You have 3 doses of potion left.",
    ]);
  });

  it("leave a vial after the last dose", () => {
    const { game, player, drink } = attacker();
    ["divine-ranging-4", "divine-ranging-3", "divine-ranging-2", "divine-ranging-1"].forEach((dose) =>
      drink(dose as ItemKind),
    );
    expect(player.inventory.count("empty-vial")).toBe(1);
    expect(game.messages.slice(-3).map(({ text }) => text)).toEqual([
      "You have 1 dose of potion left.",
      "You drink some of your divine ranging potion.",
      "You have finished your potion.",
    ]);
  });

  it("refuse a drinker on 10 hitpoints or fewer", () => {
    const { game, player, drink } = attacker();
    player.health.hitpoints = 10;
    drink("divine-super-combat-4");
    expect(player.drunkOn.size).toBe(0);
    expect(game.messages.at(-1)?.text).toBe("You need more hitpoints to survive the effects of the divine potion.");
  });

  it("start the wave drunk with the potted setting", () => {
    const { game, player } = attacker(true);
    expect(combatLevels(boostingPotions(player, game.ticks))).toEqual({
      attack: 118,
      strength: 118,
      defence: 118,
      ranged: 112,
    });
  });

  it("return the levels to normal after 5 minutes", () => {
    const { player } = attacker(true);
    expect(boostingPotions(player, DIVINE_TICKS - 1).size).toBe(2);
    expect(combatLevels(boostingPotions(player, DIVINE_TICKS)).attack).toBe(99);
  });

  it("start the boost's time over on another dose", () => {
    const { game, player, drink } = attacker(true);
    game.tick();
    drink("divine-super-combat-4");
    expect(boostingPotions(player, DIVINE_TICKS)).toEqual(new Set(["divine-super-combat"]));
    expect([...player.drunkOn.keys()]).toEqual(["divine-ranging", "divine-super-combat"]);
  });
});
