import { describe, expect, it } from "vitest";
import { EGG_AIMS } from "../../sim/cannon/egg-targets";
import { checkCommands } from "./command-check";

describe("checkCommands", () => {
  it("accepts a shot at every kind the launcher aims at", () => {
    for (const at of EGG_AIMS) {
      expect(checkCommands([{ type: "fire", egg: "red", at }])).toHaveLength(1);
    }
  });

  it("refuses a shot at something the launcher can't aim at", () => {
    expect(() => checkCommands([{ type: "fire", egg: "red", at: "player" }])).toThrow();
  });
});
