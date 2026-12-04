import { describe, expect, it } from "vitest";
import { roleOperates } from "./click-options";

describe("role options", () => {
  it("shows every role the item machines' and converter's options", () => {
    for (const kind of ["dispenser", "healer-dispenser", "attacker-dispenser", "converter"] as const) {
      expect(roleOperates("healer", { kind })).toBe(true);
    }
  });

  it("shows only the defender the trap's Fix", () => {
    expect(roleOperates("defender", { kind: "trap", trap: "east" })).toBe(true);
    expect(roleOperates("healer", { kind: "trap", trap: "east" })).toBe(false);
  });
});
