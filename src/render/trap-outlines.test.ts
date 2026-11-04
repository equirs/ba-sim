import { describe, expect, it } from "vitest";
import { PALETTE } from "./palette";
import { trapOutlines } from "./trap-outlines";

describe("trapOutlines", () => {
  const tile = { x: 3, y: 4 };

  it("outlines a trap in yellow at 1 charge and red at 0", () => {
    expect(trapOutlines({ east: { tile, charges: 1 } })).toEqual([{ tile, color: PALETTE.trapDamaged }]);
    expect(trapOutlines({ east: { tile, charges: 0 } })).toEqual([{ tile, color: PALETTE.trapBroken }]);
  });

  it("skips a trap with all its charges", () => {
    expect(trapOutlines({ east: { tile, charges: 2 } })).toEqual([]);
  });
});
