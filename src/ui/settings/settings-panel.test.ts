import { describe, expect, it } from "vitest";
import { parseSeed } from "../setup/seed-field";
import { formatMovements, parseMovements } from "./settings-panel";

describe("parseMovements", () => {
  it("splits runners on commas or spaces and keeps only direction letters", () => {
    expect(parseMovements("s, WS e")).toEqual(["s", "ws", "e"]);
    expect(parseMovements(" s,,s?w , e ")).toEqual(["s", "sw", "e"]);
    expect(parseMovements("")).toEqual([]);
  });

  it("keeps an x between directions, which leaves that movement rolled", () => {
    expect(parseMovements("sxw xe sx")).toEqual(["sxw", "xe", "s"]);
  });

  it("reads a dash or a word without direction letters as a runner without movements", () => {
    expect(parseMovements("s, -, e")).toEqual(["s", "", "e"]);
    expect(parseMovements("s x e")).toEqual(["s", "", "e"]);
  });
});

describe("formatMovements", () => {
  it("writes runners in order, with an x for ones without movements, and drops empty ones at the end", () => {
    const movements = ["ws", "", "e", ""];
    expect(formatMovements(movements)).toBe("ws x e");
    expect(parseMovements(formatMovements(movements))).toEqual(["ws", "", "e"]);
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
