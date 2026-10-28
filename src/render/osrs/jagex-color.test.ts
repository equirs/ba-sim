import { describe, expect, it } from "vitest";
import { hslToRgb } from "./jagex-color";

// reference values from RuneLite's JagexColor.HSLtoRGB
const HSLS = [0, 127, 1000, 6798, 12345, 30000, 43968, 65535];
const EXPECTED: Record<number, number[]> = {
  0.6: [1, 16711422, 16697027, 6048032, 10527638, 7448475, 2107131, 16776701],
  0.8: [1, 16711165, 16627122, 4272143, 9014398, 5673347, 988409, 16776444],
};

describe("hslToRgb", () => {
  it("matches the client's conversion at each brightness", () => {
    for (const [brightness, expected] of Object.entries(EXPECTED)) {
      expect(HSLS.map((hsl) => hslToRgb(hsl, Number(brightness)))).toEqual(expected);
    }
  });
});
