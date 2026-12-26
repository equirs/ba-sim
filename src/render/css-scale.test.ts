import { describe, expect, it } from "vitest";
import { sideScale } from "./css-scale";

describe("sideScale", () => {
  it("returns how much a side is stretched", () => {
    expect(sideScale(1500, 1000)).toBe(1.5);
    expect(sideScale(500, 1000)).toBe(0.5);
  });

  it("ignores the rounding of an unscaled side", () => {
    expect(sideScale(854.4, 854)).toBe(1);
    expect(sideScale(853.6, 854)).toBe(1);
  });

  it("counts a side without a size as unscaled", () => {
    expect(sideScale(0, 0)).toBe(1);
  });
});
