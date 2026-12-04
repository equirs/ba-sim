import { describe, expect, it } from "vitest";
import { stackOverheadText } from "./overhead-chat";

describe("overhead text", () => {
  const text = (x: number, y: number, halfWidth = 40) => ({ x, y, halfWidth, ascent: 12 });

  it("moves a later text up onto an earlier one it clashes with", () => {
    expect(stackOverheadText([text(100, 50), text(110, 52)])).toEqual([50, 38]);
  });

  it("keeps texts that sit apart where they are", () => {
    expect(stackOverheadText([text(100, 50), text(300, 50), text(100, 20)])).toEqual([50, 50, 20]);
  });

  it("climbs past every text it reaches on the way up", () => {
    expect(stackOverheadText([text(100, 50), text(100, 38), text(105, 51)])).toEqual([50, 38, 26]);
  });
});
