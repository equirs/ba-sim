import { describe, expect, it } from "vitest";
import { Rng } from "./rng";

describe("Rng", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });

  it("keeps integers within the bound", () => {
    const rng = new Rng(7);
    const rolls = Array.from({ length: 1000 }, () => rng.nextInt(6));
    expect(Math.min(...rolls)).toBe(0);
    expect(Math.max(...rolls)).toBe(5);
  });
});
