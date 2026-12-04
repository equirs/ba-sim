import { describe, expect, it } from "vitest";
import { INVENTORY_SIZE, Inventory } from "./inventory";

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

  it("stacks arrows in one slot", () => {
    const inventory = new Inventory();
    inventory.add("bullet-arrow", 300);
    inventory.add("logs");
    inventory.add("bullet-arrow", 5);
    expect(inventory.slots.slice(0, 2)).toEqual(["bullet-arrow", "logs"]);
    expect(inventory.quantityAt(0)).toBe(305);
    expect(inventory.count("bullet-arrow")).toBe(305);
    inventory.swap(0, 2);
    expect(inventory.quantityAt(2)).toBe(305);
  });
});
