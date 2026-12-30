import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";

describe("the venator's bounces", () => {
  it("go to the newest spawn in reach, a spawn check's ranger before its fighter", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    const input = new InputQueue();
    const player = game.addPlayer(tile(24, 42), "attacker", input);
    player.equipment.wear("bullet-arrow", 300);
    player.equipment.wear("venator-bow");
    while (game.ticks < 20) {
      game.tick();
    }
    const { fighter, ranger } = game.combat;
    const target = fighter.list[0]!;
    for (const npc of [...fighter.list, ...ranger.list]) {
      npc.position = target.position;
      npc.stun.start(game.ticks);
    }
    input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: 1 } });
    // rangers' arrows count as shots too
    const venatorShot = () => game.shots.find(({ kind }) => kind === "venator");
    while (venatorShot() === undefined && game.ticks < 29) {
      game.tick();
    }
    const [newFighter, newRanger] = [fighter.list[1], ranger.list[1]];
    expect(venatorShot()?.target).toBe(target);
    expect(venatorShot()).toHaveProperty("bounces", [newRanger, newFighter]);
  });
});
