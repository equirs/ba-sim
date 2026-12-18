import { describe, expect, it } from "vitest";
import { healerPlanOf, pickCode } from "./healer-plan";

const CODES = [{ text: "2-7-3-3-7" }, { text: "3-7-4-6-8", toggle: "fortyFive" }];

describe("pickCode", () => {
  it("picks the code whose toggle is on, else the one without a toggle", () => {
    expect(pickCode(CODES, { fortyFive: true })?.text).toBe("3-7-4-6-8");
    expect(pickCode(CODES, { fortyFive: false })?.text).toBe("2-7-3-3-7");
    expect(pickCode([], {})).toBeNull();
  });
});

describe("healerPlanOf", () => {
  it("reads the reserves from the header and the end", () => {
    expect(healerPlanOf({ text: "W6 3x (36 42)\n6 5 3(21) 4(27)", end: 57.0 })).toEqual({
      reserves: [36, 42],
      end: 57,
    });
    expect(healerPlanOf({ text: "W2\n2 2 4" })).toEqual({ reserves: [], end: null });
  });
});
