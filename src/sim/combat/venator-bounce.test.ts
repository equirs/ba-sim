import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";
import { bounceTargets } from "./bounces";

const NEAR = tile(20, 44);

function waveWithCombatNpcs() {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  while (game.ticks < 20) {
    game.tick();
  }
  const [fighter, newFighter] = game.combat.fighter.list as [CombatNpc, CombatNpc];
  const [ranger, newRanger] = game.combat.ranger.list as [CombatNpc, CombatNpc];
  // enters each npc's zone anew, in the order given
  const place = (at: Tile, ...npcs: CombatNpc[]) => {
    for (const npc of npcs) {
      npc.position = tile(1, 1);
      game.zoneEntries.update([npc], game.ticks);
      npc.position = at;
      game.zoneEntries.update([npc], game.ticks);
    }
  };
  place(tile(60, 60), fighter, newFighter, ranger, newRanger);
  return { game, fighter, newFighter, ranger, newRanger, place };
}

describe("the venator's bounces", () => {
  it("go to the npc that entered its zone last, and back to the first target", () => {
    const { game, fighter, newFighter, ranger, newRanger, place } = waveWithCombatNpcs();
    place(NEAR, newRanger, ranger, newFighter, fighter);
    expect(bounceTargets(game, ranger, false)).toEqual([fighter, newFighter]);
    expect(bounceTargets(game, fighter, false)).toEqual([newFighter, fighter]);
  });

  it("skip a first target that the shot kills", () => {
    const { game, fighter, newFighter, ranger, place } = waveWithCombatNpcs();
    place(NEAR, ranger, newFighter, fighter);
    expect(bounceTargets(game, fighter, true)).toEqual([newFighter, ranger]);
    place(tile(60, 60), ranger);
    expect(bounceTargets(game, fighter, true)).toEqual([newFighter]);
  });

  it("try the east zone before the west one", () => {
    const { game, fighter, newFighter, ranger, place } = waveWithCombatNpcs();
    place(tile(24, 44), newFighter);
    place(tile(23, 44), fighter, ranger);
    expect(bounceTargets(game, fighter, true)[0]).toBe(newFighter);
  });

  it("don't cross walls", () => {
    const { game, fighter, ranger, place } = waveWithCombatNpcs();
    place(tile(20, 29), fighter);
    place(tile(19, 31), ranger);
    expect(bounceTargets(game, fighter, false)).toEqual([]);
  });

  it("follow a shot from the bow", () => {
    const { game, fighter, newRanger, place } = waveWithCombatNpcs();
    const input = new InputQueue();
    const player = game.addPlayer(tile(20, 42), "attacker", input);
    player.equipment.wear("bullet-arrow", 300);
    player.equipment.wear("venator-bow");
    place(NEAR, fighter, newRanger);
    [fighter, newRanger].forEach((npc) => npc.stun.start(game.ticks));
    input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: 1 } });
    // rangers' arrows count as shots too
    const venatorShot = () => game.shots.find(({ kind }) => kind === "venator");
    while (venatorShot() === undefined && game.ticks < 29) {
      game.tick();
    }
    expect(venatorShot()?.target).toBe(fighter);
    expect(venatorShot()).toHaveProperty("bounces.0", newRanger);
  });
});
