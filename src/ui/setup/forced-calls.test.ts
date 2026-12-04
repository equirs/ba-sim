import { describe, expect, it } from "vitest";
import { ATTACK_STYLES } from "../../sim/wave/calls";
import { EGG_ITEMS, FOODS, POISON_FOODS } from "../../sim/items/items";
import { formatCalls, parseCalls } from "./forced-calls";

describe("parseCalls", () => {
  it("reads shorthands or full names split by commas or spaces", () => {
    expect(parseCalls("acc, AGG def controlled", ATTACK_STYLES)).toEqual([
      "accurate",
      "aggressive",
      "defensive",
      "controlled",
    ]);
    expect(parseCalls("r g, blue", EGG_ITEMS)).toEqual(["red-egg", "green-egg", "blue-egg"]);
    expect(parseCalls("t w m", POISON_FOODS)).toEqual(["poisoned-tofu", "poisoned-worms", "poisoned-meat"]);
    expect(parseCalls("t c w", FOODS)).toEqual(["tofu", "crackers", "worms"]);
  });

  it("skips words that don't pick exactly one call and reads the rest", () => {
    expect(parseCalls("r x g", EGG_ITEMS)).toEqual(["red-egg", "green-egg"]);
    expect(parseCalls("a acc", ATTACK_STYLES)).toEqual(["accurate"]);
    expect(parseCalls(" ", FOODS)).toEqual([]);
  });
});

describe("formatCalls", () => {
  it("writes calls that parse back to the same calls", () => {
    const calls = ["green-egg", "red-egg"] as const;
    expect(formatCalls(calls)).toBe("green, red");
    expect(parseCalls(formatCalls(calls), EGG_ITEMS)).toEqual(calls);
    expect(parseCalls(formatCalls(POISON_FOODS), POISON_FOODS)).toEqual(POISON_FOODS);
    expect(parseCalls(formatCalls(ATTACK_STYLES), ATTACK_STYLES)).toEqual(ATTACK_STYLES);
  });
});
