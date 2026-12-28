import { describe, expect, it } from "vitest";
import { matchesSearch } from "./glossary";

describe("matchesSearch", () => {
  it.each([
    ["rp", "rp Repoison", true],
    ["RP", "“rp me” Come feed it", true],
    ["rp", "warp", false],
    ["2(21)", "2(21) 2 foods", true],
    ["  henke ", "Henke ms", true],
    ["", "anything", true],
  ])("searches for %j in %j", (search, text, found) => {
    expect(matchesSearch(text, search)).toBe(found);
  });
});
