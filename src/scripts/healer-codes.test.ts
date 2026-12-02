import { describe, expect, it } from "vitest";
import { pickCode } from "./healer-codes";

const CODES = [{ text: "2-7-3-3-7" }, { text: "3-7-4-6-8", toggle: "fortyFive" }];

describe("pickCode", () => {
  it("picks the code whose toggle is on, else the one without a toggle", () => {
    expect(pickCode(CODES, { fortyFive: true })?.text).toBe("3-7-4-6-8");
    expect(pickCode(CODES, { fortyFive: false })?.text).toBe("2-7-3-3-7");
    expect(pickCode([], {})).toBeNull();
  });
});
