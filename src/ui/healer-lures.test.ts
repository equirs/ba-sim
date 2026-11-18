import { describe, expect, it } from "vitest";
import { formatHealerLures, parseHealerLures } from "./healer-lures";

describe("healer lures", () => {
  it("reads a word per healer, alternating players and runners", () => {
    expect(parseHealerLures("c1d h")).toEqual({
      byId: { 1: { lures: ["collector", 1, "defender"] }, 2: { lures: ["healer"] } },
    });
  });

  it("reads 2 as the 2nd attacker in a player's place and the 2nd runner in a runner's", () => {
    expect(parseHealerLures("22m")).toEqual({ byId: { 1: { lures: ["2nd attacker", 2, "main attacker"] } } });
  });

  it("leaves x and unknown letters rolled, and skips healers with no picks", () => {
    expect(parseHealerLures("x xxd")).toEqual({ byId: { 2: { lures: [null, null, "defender"] } } });
    expect(parseHealerLures(" x ")).toBeUndefined();
  });

  it("writes lures back as typed", () => {
    expect(formatHealerLures(parseHealerLures("c1d x mx2"))).toBe("c1d x mx2");
    expect(formatHealerLures(undefined)).toBe("");
  });
});
