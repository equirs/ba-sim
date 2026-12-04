import { describe, expect, it } from "vitest";
import { tile } from "../../sim/tile";
import { positionAlong } from "./interpolate";

describe("positionAlong", () => {
  it("stays on the tile center without steps", () => {
    expect(positionAlong(tile(3, 4), [], 0.7)).toEqual({ x: 3.5, y: 4.5 });
  });

  it("moves through each step of a run at an even pace", () => {
    const steps = [tile(1, 0), tile(2, 0)];
    expect(positionAlong(tile(0, 0), steps, 0.25)).toEqual({ x: 1, y: 0.5 });
    expect(positionAlong(tile(0, 0), steps, 0.75)).toEqual({ x: 2, y: 0.5 });
    expect(positionAlong(tile(0, 0), steps, 1)).toEqual({ x: 2.5, y: 0.5 });
  });
});
