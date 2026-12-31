import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import type { CombatNpc } from "../sim/penance/combat-npcs/combat-npc";
import { ActorStacks } from "./actor-stacks";

describe("actor stacks", () => {
  const stacked = () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    while (game.ticks < 10) {
      game.tick();
    }
    const fighter = game.combat.fighter.list[0]!;
    fighter.previousPosition = fighter.position;
    const attacker = game.addPlayer(fighter.position, "attacker", new InputQueue());
    const collector = game.addPlayer(fighter.position, "collector", new InputQueue());
    return { game, fighter, attacker, collector };
  };

  it("draws the viewer over a still stack, listing the others under them", () => {
    const { game, fighter, attacker, collector } = stacked();
    const stacks = new ActorStacks(game, collector);
    expect([...stacks.drawn].filter((actor) => [fighter, attacker, collector].includes(actor as never))).toEqual([
      collector,
    ]);
    expect(stacks.lines(collector)).toEqual([
      { kind: "player", index: 1 },
      { kind: "player", index: 0 },
      { kind: "fighter", id: fighter.id },
    ]);
    expect(stacks.lines(attacker)).toEqual([]);
  });

  it("draws other players before NPCs", () => {
    const { game, fighter, attacker } = stacked();
    const stacks = new ActorStacks(game, game.defender);
    expect(stacks.drawn.has(attacker)).toBe(true);
    expect(stacks.drawn.has(fighter)).toBe(false);
  });

  it("draws every moving actor", () => {
    const { game, fighter, attacker, collector } = stacked();
    fighter.previousPosition = tile(fighter.position.x + 1, fighter.position.y);
    const stacks = new ActorStacks(game, collector);
    expect(stacks.drawn.has(fighter)).toBe(true);
    expect(stacks.drawn.has(attacker)).toBe(false);
    expect(stacks.lines(fighter)).toEqual([{ kind: "fighter", id: fighter.id }]);
  });

  it("lists the living fighter under a dying one that is drawn, but not the dying one", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    while (game.combat.fighter.list.length < 2) {
      game.tick();
    }
    const [dying, living] = game.combat.fighter.list as [CombatNpc, CombatNpc];
    for (const fighter of [dying, living]) {
      fighter.position = tile(30, 30);
      fighter.previousPosition = tile(30, 30);
    }
    dying.diedOn = game.ticks;
    const stacks = new ActorStacks(game, game.defender);
    expect(stacks.drawn.has(dying)).toBe(true);
    expect(stacks.lines(dying)).toEqual([{ kind: "fighter", id: living.id }]);
  });

  it("draws the living fighter on a dying one's tile when Entity Hider hides the dying one", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    while (game.combat.fighter.list.length < 2) {
      game.tick();
    }
    const [dying, living] = game.combat.fighter.list as [CombatNpc, CombatNpc];
    for (const fighter of [dying, living]) {
      fighter.position = tile(30, 30);
      fighter.previousPosition = tile(30, 30);
    }
    dying.diedOn = game.ticks;
    const stacks = new ActorStacks(game, game.defender, { hideDeadNpcs: true });
    expect(stacks.drawn.has(dying)).toBe(false);
    expect(stacks.drawn.has(living)).toBe(true);
    expect(stacks.lines(living)).toEqual([{ kind: "fighter", id: living.id }]);
  });

  describe("beyond the render distance", () => {
    const apart = () => {
      const { game, fighter, attacker, collector } = stacked();
      // a fighter 16 tiles off, past the client's 15, and the attacker on the 15th tile
      collector.position = tile(fighter.position.x + 16, fighter.position.y);
      attacker.position = tile(fighter.position.x + 1, fighter.position.y);
      attacker.previousPosition = attacker.position;
      return { game, fighter, attacker, collector };
    };

    it("fades actors past it and keeps them drawn", () => {
      const { game, fighter, attacker, collector } = apart();
      const stacks = new ActorStacks(game, collector, { fadeOutOfRender: true });
      expect(stacks.drawn.has(fighter)).toBe(true);
      expect(stacks.opacity(fighter)).toBe(0.5);
      expect(stacks.opacity(attacker)).toBe(1);
    });

    it("leaves out actors past it when they're hidden, so they take no clicks", () => {
      const { game, fighter, attacker, collector } = apart();
      const stacks = new ActorStacks(game, collector, { showOutOfRender: false });
      expect(stacks.drawn.has(fighter)).toBe(false);
      expect(stacks.opacity(fighter)).toBe(0);
      expect(stacks.lines(fighter)).toEqual([]);
      expect(stacks.drawn.has(attacker)).toBe(true);
    });
  });
});
