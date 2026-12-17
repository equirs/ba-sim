import { describe, expect, it } from "vitest";
import { InventoryTags } from "../plugins/inventory-tags";
import { inventoryTagEntry } from "./inventory-tag-menu";

const at = { x: 0, y: 0 };

describe("inventoryTagEntry", () => {
  it("offers only Pick for an untagged item when nothing carried is tagged", () => {
    const entry = inventoryTagEntry(new InventoryTags(null), "tofu", ["tofu", "worms"], at);
    expect(entry.action).toBe("Inventory tag");
    expect(entry.target?.name).toBe("Tofu");
    expect(entry.submenu?.map(({ action }) => action)).toEqual(["Pick"]);
  });

  it("lists the other carried tag colors, then Pick and Reset", () => {
    const tags = new InventoryTags(null);
    tags.set("tofu", "#FF0000");
    tags.set("worms", "#00ff00");
    tags.set("crackers", "#0000ff");
    const entry = inventoryTagEntry(tags, "tofu", ["tofu", "worms", "crackers", "worms"], at);
    expect(entry.submenu?.map(({ action, actionColor }) => [action, actionColor])).toEqual([
      ["Color", "#00ff00"],
      ["Color", "#0000ff"],
      ["Pick", undefined],
      ["Reset", undefined],
    ]);
    entry.submenu![0]!.select();
    expect(tags.colorOf("tofu")).toBe("#00ff00");
    entry.submenu![3]!.select();
    expect(tags.colorOf("tofu")).toBeNull();
  });
});

describe("InventoryTags", () => {
  it("keeps tags in storage, dropping unknown items and bad colors", () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    };
    new InventoryTags(storage as unknown as Storage).set("tofu", "#ABCDEF");
    expect(new InventoryTags(storage as unknown as Storage).colorOf("tofu")).toBe("#abcdef");
    saved.set("ba-sim.inventory-tags", JSON.stringify({ tofu: "#123456", "no-such-item": "#ffffff", worms: "red" }));
    const loaded = new InventoryTags(storage as unknown as Storage);
    expect([loaded.colorOf("tofu"), loaded.colorOf("worms")]).toEqual(["#123456", null]);
  });
});
