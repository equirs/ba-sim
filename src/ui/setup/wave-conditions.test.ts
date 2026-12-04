import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { parseConditions } from "./wave-conditions";

describe("parseConditions", () => {
  it("reads exported conditions", () => {
    const { options } = testGame({ wave: 3, seed: 1794595682264, runnerMovements: ["s", "ws"] }).game;
    expect(parseConditions(JSON.stringify(options))).toEqual(options);
  });

  it("rejects text that isn't conditions", () => {
    expect(parseConditions("not json")).toBeNull();
    expect(parseConditions('{"wave": 3}')).toBeNull();
    expect(parseConditions('{"wave": 3, "seed": 1.5, "runnerMovements": []}')).toBeNull();
  });
});
