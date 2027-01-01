import { describe, expect, it } from "vitest";
import { InputQueue } from "../../../sim/controller";
import { testGame } from "../../../sim/test-game";
import { tile, type Tile } from "../../../sim/tile";
import { actorAlong } from "../../motion/interpolate";
import { playerMotion } from "../../motion/player-motion";
import { playerTurnGoal } from "./player-turn-goal";

const FIRST_SPAWN = 10;

// an attacker who just clicked the first fighter, which stands at (24, 47)
function attacking(from: Tile) {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  const input = new InputQueue();
  const player = game.addPlayer(from, "attacker", input);
  player.equipment.wear("bullet-arrow", 300);
  while (game.ticks < FIRST_SPAWN) {
    game.tick();
  }
  const fighter = game.combat.fighter.list[0]!;
  input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: fighter.id } });
  game.tick();
  const goal = () =>
    playerTurnGoal(game, player, playerMotion(player, game.ticks, 0.5), (actor) => actorAlong(actor, 0.5));
  return { game, player, fighter, goal };
}

describe("an attacker's turn", () => {
  it("is toward the target's model while standing, not the tile it was last shot on", () => {
    const { player, fighter, goal } = attacking(tile(24, 42));
    expect(player.appearance.facing).not.toBeNull();
    fighter.previousPosition = tile(28, 45);
    fighter.position = tile(29, 45);
    expect(goal()).toMatchObject({ step: null, faceTile: null, faceActor: { x: 29, y: 45.5 } });
  });

  it("is toward the target while walking into range", () => {
    const { goal } = attacking(tile(24, 25));
    const { step, faceActor } = goal();
    expect(step).not.toBeNull();
    expect(faceActor).not.toBeNull();
  });

  it("stays on the tile last shot at once the target is gone", () => {
    const { game, player, goal } = attacking(tile(24, 42));
    const { facing } = player.appearance;
    game.combat.fighter.list.length = 0;
    expect(goal()).toMatchObject({ faceActor: null, faceTile: { x: facing!.x + 0.5, y: facing!.y + 0.5 } });
  });
});
