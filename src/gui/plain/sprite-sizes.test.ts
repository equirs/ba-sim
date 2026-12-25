import { describe, expect, it } from "vitest";
import { ALL_SPRITES, FRAMED_SPRITES } from "../sprites";
import { FRAME_SIZES, SPRITE_SIZES } from "./sprite-sizes";

describe("SPRITE_SIZES", () => {
  it("has a size for every sprite the interface draws", () => {
    expect(ALL_SPRITES.filter((id) => !SPRITE_SIZES.has(id))).toEqual([]);
    expect(Object.values(FRAMED_SPRITES).filter(([id]) => !FRAME_SIZES.has(id))).toEqual([]);
  });
});
