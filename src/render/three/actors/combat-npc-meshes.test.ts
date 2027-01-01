import { describe, expect, it } from "vitest";
import { testGame } from "../../../sim/test-game";
import { tile } from "../../../sim/tile";
import { ActorStacks } from "../../actor-stacks";
import { Terrain } from "../arena/terrain";
import { CombatNpcMeshes } from "./combat-npc-meshes";
import { NpcMotions } from "./npc-motions";

const FIRST_SPAWN = 10;

// how many tiles east per tile north a ranger's model faces, partway through a tick where its target runs 2 east
function eastPerNorth(progress: number): number {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  while (game.ticks < FIRST_SPAWN) {
    game.tick();
  }
  const ranger = game.combat.ranger.list[0]!;
  const { defender } = game;
  ranger.previousPosition = ranger.position = tile(24, 30);
  ranger.target = defender;
  defender.previousPosition = tile(24, 32);
  defender.position = tile(26, 32);
  defender.stepsThisTick = [tile(25, 32), tile(26, 32)];
  const meshes = new CombatNpcMeshes({}, {}, new NpcMotions({}));
  meshes.update(game, progress, Terrain.FLAT, {
    stacks: new ActorStacks(game, defender),
    hideDeadNpcs: false,
    label: "none",
  });
  // a model faces south unturned
  return -Math.tan(meshes.bodies.get(ranger)!.rotation.y);
}

describe("a ranger's model", () => {
  it("faces its target's model, not its true tile", () => {
    expect(eastPerNorth(0)).toBeCloseTo(0);
    expect(eastPerNorth(0.5)).toBeCloseTo(0.5);
  });
});
