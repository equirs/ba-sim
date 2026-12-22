import { describe, expect, it } from "vitest";
import { preset } from "../strategies/catalog";
import { PresetMemory } from "./preset-memory";

function storageWith(saved: string | null = null): Storage {
  let value = saved;
  return { getItem: () => value, setItem: (_: string, next: string) => (value = next) } as unknown as Storage;
}

describe("PresetMemory", () => {
  it("recalls the last preset of each scroll order and wave", () => {
    const storage = storageWith();
    const memory = new PresetMemory(storage);
    memory.remember("AAHCD", 5, preset("Yolo", 5));
    memory.remember("AAHCD", 5, preset("Cape", 5));
    memory.remember("AAHCD", 9, preset("Blue", 9));
    const reopened = new PresetMemory(storage);
    expect(reopened.recall("AAHCD", 5)).toBe(preset("Cape", 5));
    expect(reopened.recall("AAHCD", 9)).toBe(preset("Blue", 9));
    expect(reopened.recall("ACHLD", 5)).toBeNull();
  });

  it("forgets a preset", () => {
    const memory = new PresetMemory(storageWith());
    memory.remember("AAHCD", 5, preset("Cape", 5));
    memory.remember("AAHCD", 5, null);
    expect(memory.recall("AAHCD", 5)).toBeNull();
  });

  it.each(["{", "null", '{"AAHCD:5":"5:Gone"}', '{"AAHCD:5":"9:Blue"}'])("ignores unusable storage, %s", (saved) => {
    expect(new PresetMemory(storageWith(saved)).recall("AAHCD", 5)).toBeNull();
  });
});
