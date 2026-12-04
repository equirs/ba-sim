import { describe, expect, it } from "vitest";
import { isFunctionKey } from "./tab-keys";

const press = (key: string, modifiers = {}) => ({ key, ctrlKey: false, altKey: false, metaKey: false, ...modifiers });

describe("isFunctionKey", () => {
  it("takes bare function keys through F12", () => {
    expect(["F1", "F5", "F12"].map((key) => isFunctionKey(press(key)))).toEqual([true, true, true]);
  });

  it("leaves other keys and browser shortcuts alone", () => {
    expect(isFunctionKey(press("F13"))).toBe(false);
    expect(isFunctionKey(press("a"))).toBe(false);
    expect(isFunctionKey(press("F5", { ctrlKey: true }))).toBe(false);
    expect(isFunctionKey(press("F4", { altKey: true }))).toBe(false);
  });
});
