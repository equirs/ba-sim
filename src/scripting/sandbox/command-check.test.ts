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

  it("takes the emotes the sim plays, by name", () => {
    for (const emote of ["skill-cape", "zombie-hand", "uri-transform"]) {
      expect(checkCommands([{ type: "emote", emote }])).toHaveLength(1);
    }
    expect(() => checkCommands([{ type: "emote" }])).toThrow();
    expect(() => checkCommands([{ type: "emote", emote: "wave" }])).toThrow();
  });
});
