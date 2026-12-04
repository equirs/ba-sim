import { describe, expect, it } from "vitest";
import { modelTextures, textureCycle, updateTextureCycle } from "./model-textures";

describe("model textures", () => {
  const texture = (direction: number, pixels: number[]) => ({ size: 1, speed: 2, direction, pixels });

  it("darken texels to the brightness and leave empty ones see-through", () => {
    const { array } = modelTextures([texture(1, [0xff8000]), texture(4, [0])], 0.5);
    expect([...(array.image.data as Uint8Array)]).toEqual([255, 181, 0, 255, 0, 0, 0, 0]);
  });

  it("scroll a 128th of the texture per unit of speed each cycle, up for direction 1 and right for 4", () => {
    const { scrolls } = modelTextures([texture(1, [1]), texture(4, [1])], 1);
    expect(scrolls.map(({ x, y }) => [x, y])).toEqual([
      [0, -2 / 128],
      [2 / 128, 0],
    ]);
  });

  it("repeat the cycle every 128 client cycles", () => {
    updateTextureCycle(20 * 130 + 5);
    expect(textureCycle.value).toBe(2);
  });
});
