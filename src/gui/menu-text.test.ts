import { describe, expect, it } from "vitest";
import { menuRuns } from "./menu-text";

const USE_ON_HEALER = { action: "Use", using: "Poisoned worms" } as const;

describe("menu text", () => {
  it("colors a share of the name by the target's health", () => {
    const runs = menuRuns({ ...USE_ON_HEALER, target: { name: "Penance Healer", kind: "npc", health: 0.5 } });
    expect(runs.slice(-2)).toEqual([
      { text: "Penance", color: "#ff0000" },
      { text: " Healer", color: "#808080" },
    ]);
  });

  it("keeps the suffix's colors", () => {
    const suffix = [{ text: "#3", color: "#ffffff" }];
    const runs = menuRuns({ ...USE_ON_HEALER, target: { name: "Penance Healer", kind: "npc", health: 1, suffix } });
    expect(runs.slice(-2)).toEqual([
      { text: " ", color: "#ffffff" },
      { text: "#3", color: "#ffffff" },
    ]);
  });

  it("keeps the kinds' colors without a health", () => {
    const runs = menuRuns({ ...USE_ON_HEALER, target: { name: "Penance Healer", kind: "npc" } });
    expect(runs.at(-1)).toEqual({ text: "Penance Healer", color: "#ffff00" });
  });
});
