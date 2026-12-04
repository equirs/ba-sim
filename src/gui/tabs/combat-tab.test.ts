import { describe, expect, it } from "vitest";
import { pickStyle } from "../../sim/combat/wield";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { combatOptionsAt, shownAttackStyle } from "./combat-tab";

const ORIGIN = { x: 0, y: 0 };
const actionAt = (point: { x: number; y: number }, player: Parameters<typeof combatOptionsAt>[2]) =>
  combatOptionsAt(ORIGIN, point, player).map(({ action }) => action);

describe("combat options tab", () => {
  it("offers the unarmed styles without a weapon, with Block below Punch", () => {
    const { game } = testGame();
    const defender = game.defender;
    expect(actionAt({ x: 30, y: 60 }, defender)).toEqual(["Punch"]);
    expect(actionAt({ x: 110, y: 60 }, defender)).toEqual(["Kick"]);
    expect(actionAt({ x: 30, y: 110 }, defender)).toEqual(["Block"]);
    expect(actionAt({ x: 110, y: 110 }, defender)).toEqual([]);
  });

  it("lists auto retaliate, which does nothing, and the spec bar only for a spec weapon", () => {
    const { game } = testGame();
    const attacker = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
    expect(combatOptionsAt(ORIGIN, { x: 60, y: 170 }, attacker)).toEqual([
      { action: "Auto retaliate", target: null, command: null },
    ]);
    expect(actionAt({ x: 60, y: 215 }, attacker)).toEqual([]);
    attacker.equipment.wear("dragon-claws");
    expect(combatOptionsAt(ORIGIN, { x: 60, y: 215 }, attacker)[0]!.command).toEqual({ type: "toggle-spec" });
  });

  it("picks an unarmed style, but not the button it lacks", () => {
    const { game } = testGame();
    pickStyle(game.defender, 3);
    expect(game.defender.attackStyle).toBe(3);
    pickStyle(game.defender, 2);
    expect(game.defender.attackStyle).toBe(3);
  });
});

describe("styles by weapon category", () => {
  it("start bows on rapid, the blowpipe on longrange and the rest on their first style", () => {
    const { game } = testGame();
    expect(game.defender.attackStyle).toBe(0);
    const attacker = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
    attacker.equipment.wear("3rd-age-bow");
    expect(attacker.attackStyle).toBe(1);
    attacker.equipment.wear("toxic-blowpipe");
    expect(attacker.attackStyle).toBe(3);
    attacker.equipment.wear("dragon-claws");
    expect(attacker.attackStyle).toBe(0);
  });

  it("remember each category's pick apart from the others", () => {
    const { game } = testGame();
    const attacker = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
    attacker.equipment.wear("dragon-claws");
    pickStyle(attacker, 2);
    attacker.equipment.wear("dark-bow");
    expect(attacker.attackStyle).toBe(1);
    pickStyle(attacker, 3);
    attacker.equipment.wear("dragon-claws");
    expect(attacker.attackStyle).toBe(2);
    attacker.equipment.wear("venator-bow");
    expect(attacker.attackStyle).toBe(3);
  });

  it("lights the style button clicked last before the tick applies it", () => {
    const { game } = testGame();
    const attacker = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
    expect(shownAttackStyle(attacker, [])).toBe(attacker.attackStyle);
    const clicks = [
      { type: "attack-style", button: 0 },
      { type: "toggle-spec" },
      { type: "attack-style", button: 3 },
    ] as const;
    expect(shownAttackStyle(attacker, clicks)).toBe(3);
  });
});
