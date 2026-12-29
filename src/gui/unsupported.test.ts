import { expect, it } from "vitest";
import { grayscale } from "./unsupported";

it("grays pixels by their luminance and keeps their opacity", () => {
  const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128, 247, 240, 223, 0]);
  const gray = grayscale({ data } as unknown as ImageData);
  expect([...gray.data]).toEqual([54, 54, 54, 255, 182, 182, 182, 128, 240, 240, 240, 0]);
});
