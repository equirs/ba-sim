import { describe, expect, it } from "vitest";
import { defaultLoadout } from "../../sim/player/attacker-loadout";
import { LoadoutEditor } from "./loadout-editor";

const slot = (n: number) => ({ kind: "inventory", slot: n }) as const;

function editor(): LoadoutEditor {
  return new LoadoutEditor("second", defaultLoadout("second"));
}

describe("loadout editor", () => {
  it("puts an item from the list in a slot, replacing what was there but never the horn", () => {
    const loadout = editor();
    loadout.move({ kind: "list", item: "scorching-bow" }, slot(1));
    expect(loadout.loadout.inventory[1]).toBe("scorching-bow");
    loadout.move({ kind: "list", item: "scorching-bow" }, slot(0));
    expect(loadout.loadout.inventory[0]).toBe("attacker-horn");
  });

  it("rearranges slots, and removes items dropped on the list, except the horn", () => {
    const loadout = editor();
    loadout.move(slot(0), slot(20));
    expect(loadout.loadout.inventory[20]).toBe("attacker-horn");
    loadout.move(slot(20), { kind: "list", item: "dark-bow" });
    expect(loadout.loadout.inventory[20]).toBe("attacker-horn");
    loadout.move(slot(1), { kind: "list", item: "dark-bow" });
    expect(loadout.loadout.inventory[1]).toBeNull();
  });

  it("wears gear dropped on the equipment in its own slot, swapping out what was worn", () => {
    const loadout = editor();
    const bow = loadout.loadout.inventory.indexOf("venator-bow");
    loadout.move(slot(bow), { kind: "worn", slot: "head" });
    expect(loadout.itemAt({ kind: "worn", slot: "weapon" })).toBe("venator-bow");
    expect(loadout.loadout.inventory[bow]).toBe("3rd-age-bow");
    loadout.move(slot(0), { kind: "worn", slot: "head" });
    expect(loadout.loadout.inventory[0]).toBe("attacker-horn");
  });

  it("takes worn gear into an empty slot or swaps it with gear for its slot, and clicks like Wield and Remove", () => {
    const loadout = editor();
    const free = loadout.loadout.inventory.indexOf(null);
    loadout.move({ kind: "worn", slot: "neck" }, slot(free));
    expect(loadout.loadout.inventory[free]).toBe("necklace-of-rupture");
    expect(loadout.itemAt({ kind: "worn", slot: "neck" })).toBeNull();
    loadout.click(slot(free));
    expect(loadout.itemAt({ kind: "worn", slot: "neck" })).toBe("necklace-of-rupture");
    loadout.click({ kind: "worn", slot: "neck" });
    expect(loadout.loadout.inventory).toContain("necklace-of-rupture");
  });

  it("keeps the main's scroll like the horn: it moves but can't be removed or replaced", () => {
    const loadout = new LoadoutEditor("main", defaultLoadout("main"));
    const scroll = loadout.loadout.inventory.indexOf("ba-scroll");
    loadout.move(slot(scroll), { kind: "list", item: null });
    loadout.move({ kind: "list", item: "dark-bow" }, slot(scroll));
    expect(loadout.loadout.inventory[scroll]).toBe("ba-scroll");
  });

  it("moves an item's old copy when the list adds it again, except potions", () => {
    const loadout = editor();
    const free = loadout.loadout.inventory.flatMap((kind, i) => (kind === null ? [i] : []));
    const rangings = () => loadout.loadout.inventory.filter((kind) => kind === "divine-ranging-4").length;
    const before = loadout.loadout.inventory.indexOf("dark-bow");
    loadout.move({ kind: "list", item: "dark-bow" }, slot(free[0]!));
    expect(loadout.loadout.inventory.indexOf("dark-bow")).toBe(free[0]);
    expect(loadout.loadout.inventory[before]).toBeNull();
    loadout.move({ kind: "list", item: "3rd-age-bow" }, slot(before));
    expect(loadout.itemAt({ kind: "worn", slot: "weapon" })).toBeNull();
    const potions = rangings();
    loadout.move({ kind: "list", item: "divine-ranging-4" }, slot(free[1]!));
    loadout.click({ kind: "list", item: "divine-ranging-4" });
    expect(rangings()).toBe(potions + 2);
    loadout.click({ kind: "list", item: "dark-bow" });
    expect(loadout.loadout.inventory.filter((kind) => kind === "dark-bow")).toHaveLength(1);
  });

  it("takes off a two-handed bow for a shield, into a free slot, or refuses without one", () => {
    const loadout = new LoadoutEditor("main", defaultLoadout("main"));
    const free = loadout.loadout.inventory.indexOf(null);
    loadout.move({ kind: "list", item: "mind-shield" }, { kind: "worn", slot: "shield" });
    expect(loadout.itemAt({ kind: "worn", slot: "shield" })).toBe("mind-shield");
    expect(loadout.itemAt({ kind: "worn", slot: "weapon" })).toBeNull();
    expect(loadout.loadout.inventory[free]).toBe("3rd-age-bow");
    loadout.click(slot(free));
    expect(loadout.itemAt({ kind: "worn", slot: "shield" })).toBeNull();
    expect(loadout.loadout.inventory[free]).toBe("mind-shield");
    const full = new LoadoutEditor("main", {
      worn: ["dark-bow"],
      inventory: ["attacker-horn", "ba-scroll", ...new Array<"dragon-claws">(26).fill("dragon-claws")],
    });
    full.move({ kind: "list", item: "mind-shield" }, { kind: "worn", slot: "shield" });
    expect(full.itemAt({ kind: "worn", slot: "weapon" })).toBe("dark-bow");
  });
});
