import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { roleOperates, shiftWalk } from "./click-options";
import { menuOptions } from "./menu-options";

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

describe("left-click", () => {
  it("never examines, even against the sky", () => {
    const { game } = testGame();
    const [top, examine] = menuOptions(game, [{ kind: "launcher-npc", tile: tile(40, 34) }], null);
    expect(top).toMatchObject({ action: "Walk here", command: null });
    expect(examine!.action).toBe("Examine");
  });
});

describe("shift-click", () => {
  it("puts Walk here first, even against the sky", () => {
    const { game } = testGame();
    const options = menuOptions(game, [{ kind: "attacker-dispenser" }], null);
    expect(shiftWalk(options).map(({ action }) => action)).toEqual(["Walk here", "Take-Arrows", "Examine"]);
  });
});
