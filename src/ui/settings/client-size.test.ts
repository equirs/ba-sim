import { describe, expect, it } from "vitest";
import { CLIENT_HEIGHT, CLIENT_WIDTH, parseClientSide } from "./client-size";

describe("parseClientSide", () => {
  it("reads a whole number within the bounds", () => {
    expect(parseClientSide(" 1000 ", CLIENT_WIDTH)).toBe(1000);
    expect(parseClientSide("800.4", CLIENT_HEIGHT)).toBe(800);
  });

  it("clamps to RuneLite's bounds", () => {
    expect(parseClientSide("400", CLIENT_WIDTH)).toBe(765);
    expect(parseClientSide("99999", CLIENT_WIDTH)).toBe(7680);
    expect(parseClientSide("400", CLIENT_HEIGHT)).toBe(503);
    expect(parseClientSide("99999", CLIENT_HEIGHT)).toBe(2160);
  });

  it("treats blank or other text as no size", () => {
    expect(parseClientSide("", CLIENT_WIDTH)).toBeNull();
    expect(parseClientSide("  ", CLIENT_WIDTH)).toBeNull();
    expect(parseClientSide("abc", CLIENT_WIDTH)).toBeNull();
    expect(parseClientSide("Infinity", CLIENT_WIDTH)).toBeNull();
  });
});
