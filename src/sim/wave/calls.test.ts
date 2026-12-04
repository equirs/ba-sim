import { describe, expect, it } from "vitest";
import { CallSequence } from "./calls";
import { FOODS } from "../items/items";

describe("CallSequence", () => {
  it("always changes the call", () => {
    const calls = new CallSequence(3, FOODS);
    for (let i = 1; i < 50; i++) {
      expect(calls.at(i)).not.toBe(calls.at(i - 1));
    }
  });

  it("rolls the same calls however they are read", () => {
    const inOrder = new CallSequence(7, FOODS);
    const skipping = new CallSequence(7, FOODS);
    const read = Array.from({ length: 10 }, (_, i) => inOrder.at(i));
    expect(skipping.at(9)).toBe(read[9]);
    expect(Array.from({ length: 10 }, (_, i) => skipping.at(i))).toEqual(read);
  });

  it("plays forced calls first, skipping back to back repeats, then rolls", () => {
    const calls = new CallSequence(1, FOODS, ["tofu", "tofu", "worms", "tofu"]);
    expect([0, 1, 2].map((i) => calls.at(i))).toEqual(["tofu", "worms", "tofu"]);
    expect(calls.at(3)).not.toBe("tofu");
  });
});
