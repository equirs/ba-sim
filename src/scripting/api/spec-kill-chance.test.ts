import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import type { ItemKind } from "../../sim/items/items";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { AttackerView } from "./attacker-api";

// a wave's attacker view, with the items carried
function attacker(wave: number, ...items: ItemKind[]) {
  const { game } = testGame({ wave });
  const player = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
  items.forEach((item) => player.inventory.add(item));
  return { game, player, me: new AttackerView(game, player, 3) };
}

describe("spec kill chance", () => {
  it("counts the switch's items only when the player holds them", () => {
    const { me, player } = attacker(4, "burning-claws");
    const without = me.specKillChance("burning-claws", "fighter", "aggressive", ["amulet-of-torture"]);
    player.inventory.add("amulet-of-torture");
    const withAmulet = me.specKillChance("burning-claws", "fighter", "aggressive", ["amulet-of-torture"]);
    expect(withAmulet).toBeGreaterThan(without);
  });

  it("counts the potion boosts holding now", () => {
    const { game, me, player } = attacker(4, "burning-claws");
    const unpotted = me.specKillChance("burning-claws", "ranger", "accurate");
    player.drunkOn.set("divine-super-combat", game.ticks);
    expect(me.specKillChance("burning-claws", "ranger", "accurate")).toBeGreaterThan(unpotted);
  });

  it("drops as the wave's penance get tougher", () => {
    const early = attacker(2, "magic-shortbow-i").me.specKillChance("magic-shortbow-i", "fighter", "controlled");
    const late = attacker(9, "magic-shortbow-i").me.specKillChance("magic-shortbow-i", "fighter", "controlled");
    expect(late).toBeLessThan(early);
  });
});
