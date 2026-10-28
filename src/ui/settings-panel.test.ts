import { describe, expect, it } from "vitest";
import { parseMovements, parseSeed } from "./settings-panel";

describe("parseMovements", () => {
  it("splits runners on commas or spaces and keeps only direction letters", () => {
    expect(parseMovements("s, WS e")).toEqual(["s", "ws", "e"]);
    expect(parseMovements(" s,,x , n ")).toEqual(["s"]);
    expect(parseMovements("")).toEqual([]);
  });
});

describe("parseSeed", () => {
  it("reads a whole number, and treats blank or other text as no seed", () => {
    expect(parseSeed(" 1730140000000 ")).toBe(1730140000000);
    expect(parseSeed("")).toBeNull();
    expect(parseSeed("1.5")).toBeNull();
    expect(parseSeed("abc")).toBeNull();
  });
});
