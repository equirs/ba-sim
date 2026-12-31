import { describe, expect, it } from "vitest";
import { CallSequence } from "./calls";
import { FOODS, type Food } from "../items/items";
import { SeededRolls } from "../rolls/seeded-rolls";

function foodCalls(seed: number, forced: readonly Food[] = []) {
  const rolls = new SeededRolls(seed);
  return new CallSequence(FOODS, (others) => rolls.call("defender", others), forced);
}

describe("CallSequence", () => {
  it("always changes the call", () => {
    const calls = foodCalls(3);
    for (let i = 1; i < 50; i++) {
      expect(calls.at(i)).not.toBe(calls.at(i - 1));
    }
  });

  it("rolls the same calls however they are read", () => {
    const inOrder = foodCalls(7);
    const skipping = foodCalls(7);
    const read = Array.from({ length: 10 }, (_, i) => inOrder.at(i));
    expect(skipping.at(9)).toBe(read[9]);
    expect(Array.from({ length: 10 }, (_, i) => skipping.at(i))).toEqual(read);
  });

  it("plays forced calls first, skipping back to back repeats, then rolls", () => {
    const calls = foodCalls(1, ["tofu", "tofu", "worms", "tofu"]);
    expect([0, 1, 2].map((i) => calls.at(i))).toEqual(["tofu", "worms", "tofu"]);
    expect(calls.at(3)).not.toBe("tofu");
  });
});
