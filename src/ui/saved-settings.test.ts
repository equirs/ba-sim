import { describe, expect, it } from "vitest";
import { parseSaved } from "./saved-settings";

describe("parseSaved", () => {
  it("keeps string and boolean settings", () => {
    expect(parseSaved('{"wave":"5","hammer":false,"level":3,"seed":null}')).toEqual({ wave: "5", hammer: false });
  });

  it("reads nothing from missing or malformed storage", () => {
    expect(parseSaved(null)).toEqual({});
    expect(parseSaved("[1,2]")).toEqual({});
    expect(parseSaved("{")).toEqual({});
  });
});
