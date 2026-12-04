import { describe, expect, it } from "vitest";
import { MemoryStorage } from "../../markers/memory-storage";
import { SpellFilters } from "./spell-filters";

const KEY = "ba-sim.spell-filters.test";

describe("SpellFilters", () => {
  it("starts with the rows it's given off, and keeps toggles across page loads", () => {
    const storage = new MemoryStorage();
    const filters = new SpellFilters(storage, KEY, ["combat"]);
    expect(filters.isOn("combat")).toBe(false);
    expect(filters.isOn("teleport")).toBe(true);
    filters.toggle("combat");
    expect(new SpellFilters(storage, KEY, ["combat"]).isOn("combat")).toBe(true);
    filters.toggle("teleport");
    expect(new SpellFilters(storage, KEY, ["combat"]).isOn("teleport")).toBe(false);
  });

  it("keeps each key's rows apart", () => {
    const storage = new MemoryStorage();
    new SpellFilters(storage, KEY).toggle("runes");
    expect(new SpellFilters(storage, "other").isOn("runes")).toBe(true);
  });

  it("ignores saved rows it doesn't know", () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, '["bogus","teleport"]');
    const filters = new SpellFilters(storage, KEY);
    expect(filters.isOn("teleport")).toBe(false);
    expect(filters.isOn("combat")).toBe(true);
  });

  it("falls back on the starting rows when the saved value is unusable", () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, "not json");
    expect(new SpellFilters(storage, KEY, ["combat"]).isOn("combat")).toBe(false);
  });

  it("works without storage", () => {
    const filters = new SpellFilters(null, KEY);
    filters.toggle("runes");
    expect(filters.isOn("runes")).toBe(false);
  });
});
