import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { FIRST_CALL_CHANGE } from "../wave/schedule";
import { tile } from "../tile";
import { trainedSkills, xpOf } from "./xp";

describe("combat experience", () => {
  it("trains the style's skills and hitpoints", () => {
    expect(trainedSkills({ name: "Rapid", type: "ranged", stance: "rapid" })).toEqual(["ranged", "hitpoints"]);
    expect(trainedSkills({ name: "Longrange", type: "ranged", stance: "longrange" })).toEqual([
      "ranged",
      "defence",
      "hitpoints",
    ]);
    expect(trainedSkills({ name: "Lunge", type: "stab", stance: "controlled" })).toEqual([
      "attack",
      "strength",
      "defence",
      "hitpoints",
    ]);
  });

  it("gives 4 a damage to the style, shared, and 4/3 to hitpoints", () => {
    const gain = {
      tick: 0,
      player: null as never,
      damage: 12,
      skills: ["ranged", "defence", "hitpoints"] as const,
      targets: [],
    };
    expect(xpOf(gain, "ranged")).toBe(24);
    expect(xpOf(gain, "defence")).toBe(24);
    expect(xpOf(gain, "hitpoints")).toBe(16);
    expect(xpOf(gain, "attack")).toBe(0);
  });

  it("is granted on the attack tick, with the level bonus for the called style", () => {
    const { game } = testGame({
      spawnCombatNpcs: true,
      spawnHealers: false,
      spawnRunners: false,
      forcedCalls: { attacker: ["controlled"] },
    });
    while (game.combat.fighter.list.length === 0) {
      game.tick();
    }
    const fighter = game.combat.fighter.list[0]!;
    const input = new InputQueue();
    const player = game.addPlayer(tile(fighter.position.x, fighter.position.y - 3), "attacker", input);
    player.equipment.wear("bullet-arrow", 300);
    input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: fighter.id } });
    game.tick();
    expect(player.appearance.animation?.tick).toBe(game.ticks);
    expect(game.xpGains).toHaveLength(1);
    const [gain] = game.xpGains;
    expect(gain).toMatchObject({ tick: game.ticks, player, skills: ["ranged", "hitpoints"] });
    expect(gain!.damage).toBeGreaterThanOrEqual(5);
    expect(fighter.hits).toEqual([]);
  });

  it("grants xp for an attack that answered the call, though its hit lands after the call changes", () => {
    const { game } = testGame({
      spawnCombatNpcs: true,
      spawnHealers: false,
      spawnRunners: false,
      forcedCalls: { attacker: ["controlled", "accurate"] },
    });
    while (game.combat.fighter.list.length === 0) {
      game.tick();
    }
    const fighter = game.combat.fighter.list[0]!;
    const input = new InputQueue();
    const player = game.addPlayer(tile(fighter.position.x, fighter.position.y - 3), "attacker", input);
    player.equipment.wear("bullet-arrow", 300);
    // the bow's hit lands 2 ticks after the attack, past the call change on tick 51
    while (game.ticks < FIRST_CALL_CHANGE - 2) {
      game.tick();
    }
    input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: fighter.id } });
    game.tick();
    expect(player.appearance.animation?.tick).toBe(game.ticks);
    expect(game.xpGains).toHaveLength(1);
    while (fighter.hits.length === 0) {
      game.tick();
    }
    expect(fighter.hits[0]!.tick).toBeGreaterThan(FIRST_CALL_CHANGE);
    expect(fighter.hits[0]!.amount).toBeGreaterThanOrEqual(5);
  });
});
