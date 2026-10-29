import { describe, expect, it } from "vitest";
import { INVENTORY_SIZE, Inventory, withSwaps } from "./inventory";

describe("Inventory", () => {
  it("fills slots in order until full", () => {
    const inventory = new Inventory();
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      expect(inventory.add("tofu")).toBe(true);
    }
    expect(inventory.add("worms")).toBe(false);
    expect(inventory.freeSlots).toBe(0);
  });

  it("reuses the first free slot", () => {
    const inventory = new Inventory();
    inventory.add("horn");
    inventory.add("tofu");
    inventory.takeFrom(0);
    inventory.add("logs");
    expect(inventory.slots.slice(0, 2)).toEqual(["logs", "tofu"]);
  });

  it("removes the first item of a kind", () => {
    const inventory = new Inventory();
    inventory.add("logs");
    inventory.add("tofu");
    inventory.add("logs");
    expect(inventory.remove("logs")).toBe(true);
    expect(inventory.slots.slice(0, 3)).toEqual([null, "tofu", "logs"]);
    expect(inventory.remove("worms")).toBe(false);
  });

  it("swaps two slots, or moves an item into a free one", () => {
    const inventory = new Inventory();
    inventory.add("logs");
    inventory.add("tofu");
    inventory.swap(0, 1);
    inventory.swap(1, 3);
    expect(inventory.slots.slice(0, 4)).toEqual(["tofu", null, null, "logs"]);
  });

  it("shows pending swaps in order, leaving other commands alone", () => {
    const slots = ["horn", "tofu", "worms", null] as const;
    const commands = [
      { type: "swap", from: 1, to: 2 },
      { type: "drop", slot: 1 },
      { type: "swap", from: 2, to: 3 },
    ] as const;
    expect(withSwaps(slots, commands)).toEqual(["horn", "worms", null, "tofu"]);
  });
});
