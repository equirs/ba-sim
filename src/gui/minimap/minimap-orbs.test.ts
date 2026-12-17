import { describe, expect, it } from "vitest";
import type { DisplayOptions } from "../../render/view";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { orbOptionsAt, shownOrbs, valueColor, type OrbHiding } from "./minimap-orbs";

const HIDE_ALL: OrbHiding = {
  hideOrbs: "non-attacker",
  hideHitpointsOrb: true,
  hidePrayerOrb: true,
  hideRunOrb: true,
  hideSpecOrb: true,
  hideXpOrb: true,
};
const VIEW = { width: 765, height: 503 };
// a point on each orb's click box in a 765 pixel wide view
const RUN_ORB = { x: 570, y: 120 };
const SPEC_ORB = { x: 592, y: 146 };

describe("orb text", () => {
  it("runs from green when full, through yellow at half, to red when empty", () => {
    expect(valueColor(99, 99)).toBe("#00ff00");
    expect(valueColor(49, 99)).toBe("#ffff00");
    expect(valueColor(75, 100)).toBe("#80ff00");
    expect(valueColor(25, 100)).toBe("#ff7f00");
    expect(valueColor(0, 100)).toBe("#ff0000");
  });
});

describe("Orb Hider", () => {
  it("hides the checked orbs from every role but the attacker by default", () => {
    expect(shownOrbs(HIDE_ALL, "healer")).toEqual([]);
    expect(shownOrbs(HIDE_ALL, "attacker")).toEqual(["hitpoints", "prayer", "run", "spec"]);
    expect(shownOrbs({ ...HIDE_ALL, hideRunOrb: false }, "defender")).toEqual(["run"]);
  });

  it("can hide them from every role, and hides none with the plugin off", () => {
    expect(shownOrbs({ ...HIDE_ALL, hideOrbs: "all" }, "attacker")).toEqual([]);
    expect(shownOrbs({ ...HIDE_ALL, hideOrbs: "all", hideRunOrb: false }, "attacker")).toEqual(["run"]);
    expect(shownOrbs({ ...HIDE_ALL, hideOrbs: "none" }, "collector")).toHaveLength(4);
  });
});

describe("orb options", () => {
  const NONE: DisplayOptions["hideOrbs"] = "none";
  const shown = shownOrbs({ ...HIDE_ALL, hideOrbs: NONE }, "attacker");

  it("toggles run from the run orb", () => {
    const { game } = testGame();
    expect(orbOptionsAt(VIEW, RUN_ORB, game.defender, shown)).toEqual([
      { action: "Toggle Run", target: null, command: { type: "toggle-run" } },
    ]);
  });

  it("uses or turns off the spec only with a special attack weapon", () => {
    const { game } = testGame();
    expect(orbOptionsAt(VIEW, SPEC_ORB, game.defender, shown)).toEqual([]);
    const attacker = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
    attacker.equipment.wear("dragon-claws");
    const [use] = orbOptionsAt(VIEW, SPEC_ORB, attacker, shown);
    expect(use).toMatchObject({ action: "Use", command: { type: "toggle-spec" } });
    attacker.spec.armed = true;
    expect(orbOptionsAt(VIEW, SPEC_ORB, attacker, shown)[0]!.action).toBe("Deactivate");
  });
});
