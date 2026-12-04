import { describe, expect, it } from "vitest";
import { defaultLoadout, loadoutItems, parseLoadout, parseLoadouts } from "./attacker-loadout";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";

describe("attacker loadouts", () => {
  it("default to the user's saved main loadout, with free slots for the arrows", () => {
    const main = defaultLoadout("main").inventory;
    expect(main.slice(0, 2)).toEqual(["attacker-horn", "amulet-of-rancour"]);
    expect([8, 9, 12, 13].map((slot) => main[slot])).toEqual([null, null, null, null]);
    expect(main).toEqual(expect.arrayContaining(["stone-tablet", "nuffs-certificate", "herblore-cape", "ba-scroll"]));
    expect(defaultLoadout("second").inventory).not.toContain("ba-scroll");
    expect(defaultLoadout("main").worn).toContain("infernal-max-cape");
  });

  it("parse saved loadouts, dropping items the seat can't hold, keeping one item per worn slot and the horn", () => {
    const loadout = parseLoadout(
      { worn: ["void-ranger-helm", "void-melee-helm", "crackers"], inventory: ["ba-scroll", "dark-bow", "nonsense"] },
      "second",
    );
    expect(loadout?.worn).toEqual(["void-melee-helm"]);
    expect(loadout?.inventory.slice(0, 3)).toEqual(["attacker-horn", "dark-bow", null]);
    expect(loadout?.inventory).toHaveLength(28);
    expect(parseLoadout("nope", "main")).toBeNull();
    const main = parseLoadout(
      {
        worn: ["dark-bow"],
        inventory: ["dark-bow", "venator-bow", "venator-bow", "divine-ranging-4", "divine-ranging-4"],
      },
      "main",
    );
    // the worn bow's copy and the second venator bow go, and the required items take the first free slots
    expect(main?.inventory.slice(0, 6)).toEqual([
      "attacker-horn",
      "venator-bow",
      "ba-scroll",
      "divine-ranging-4",
      "divine-ranging-4",
      null,
    ]);
    expect(parseLoadout({ worn: ["dark-bow", "mind-shield"], inventory: [] }, "main")?.worn).toEqual(["dark-bow"]);
    expect(parseLoadouts("{bad json")).toEqual({});
  });

  it("offer the main the scroller's items and the second attacker combat gear only", () => {
    expect(loadoutItems("main")).toEqual(expect.arrayContaining(["stone-tablet", "mind-shield", "elemental-shield"]));
    expect(loadoutItems("second")).not.toContain("stone-tablet");
    expect(loadoutItems("second")).toContain("scorching-bow");
  });

  it("dress each attacker seat in its own loadout at wave start", () => {
    const inventory = [null, "attacker-horn", "dark-bow"] as const;
    const { game } = testGame({
      attackerLoadouts: {
        main: { worn: ["venator-bow"], inventory: [...inventory, ...new Array<null>(25).fill(null)] },
      },
    });
    const main = game.addPlayer(tile(24, 46), "attacker", new InputQueue(), { scroller: true });
    const second = game.addPlayer(tile(25, 46), "attacker", new InputQueue());
    expect(main.equipment.weapon).toBe("venator-bow");
    expect(main.inventory.slots.slice(0, 3)).toEqual(inventory);
    expect(second.inventory.slots).toEqual(defaultLoadout("second").inventory);
  });
});
