import { describe, expect, it } from "vitest";
import { slideParagraphs } from "./slide-text";

describe("slideParagraphs", () => {
  it("splits paragraphs at blank lines and links out of the text", () => {
    expect(slideParagraphs("Stock up.\n\nStrat by [Henke](https://example.com/watch?v=1).")).toEqual([
      [{ text: "Stock up." }],
      [{ text: "Strat by " }, { text: "Henke", url: "https://example.com/watch?v=1" }, { text: "." }],
    ]);
  });

  it("splits bold text out of the text", () => {
    expect(slideParagraphs("**Tip**: stock up, 2 ** 3")).toEqual([
      [{ text: "Tip", bold: true }, { text: ": stock up, 2 ** 3" }],
    ]);
  });

  it("leaves links that aren't to websites as text", () => {
    expect(slideParagraphs("[click](javascript:alert)")).toEqual([[{ text: "[click](javascript:alert)" }]]);
  });
});
