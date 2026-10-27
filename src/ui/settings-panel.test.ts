import { describe, expect, it } from "vitest";
import { parseMovements } from "./settings-panel";

describe("parseMovements", () => {
  it("splits runners on commas or spaces and keeps only direction letters", () => {
    expect(parseMovements("s, WS e")).toEqual(["s", "ws", "e"]);
    expect(parseMovements(" s,,x , n ")).toEqual(["s"]);
    expect(parseMovements("")).toEqual([]);
  });
});
