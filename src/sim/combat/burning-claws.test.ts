import { describe, expect, it } from "vitest";
import type { Command } from "../commands/commands";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";

const ATTACK: Command = { type: "interact", target: { kind: "attack", npc: "fighter", id: 1 } };

// a wave 9 attacker with burning claws on, beside the fighter's spawn once it's up, with controlled called. Its
// fighter has more hitpoints than a max spec deals.
function clawed() {
  const { game } = testGame({
    wave: 9,
    spawnCombatNpcs: true,
    spawnHealers: false,
    spawnRunners: false,
    forcedCalls: { attacker: ["controlled"] },
    alwaysMaxHit: true,
  });
  const input = new InputQueue();
  const { x, y } = game.combat.fighter.spawnTile;
  const player = game.addPlayer(tile(x, y + 1), "attacker", input);
  player.equipment.wear("burning-claws");
  player.attackStyle = 2;
  while (game.combat.fighter.list.length === 0) {
    game.tick();
  }
  return { game, input, player, fighter: game.combat.fighter.list[0]! };
}

describe("burning claws", () => {
  it("spec for 35% with two hits and a third a tick later, each starting a burn of 1 every 4 ticks", () => {
    const { game, input, player, fighter } = clawed();
    input.push({ type: "toggle-spec" });
    input.push(ATTACK);
    game.tick();
    expect(player.spec.energy).toBe(65);
    // no swings after the spec, so only burns hit
    player.interaction = null;
    game.tick();
    const landed = game.ticks;
    game.tick();
    expect(fighter.hits.map(({ tick, style }) => ({ tick, style }))).toEqual(
      [landed, landed, landed + 1].map((tick) => ({ tick, style: "damage" })),
    );
    expect(fighter.hitpoints).toBeGreaterThan(3);
    const burns: { amount: number; tick: number }[] = [];
    while (game.ticks < landed + 5) {
      game.tick();
      const now = fighter.hits.filter(({ style, tick }) => style === "burn" && tick === game.ticks);
      burns.push(...now.map(({ amount, tick }) => ({ amount, tick })));
    }
    expect(burns).toEqual([landed + 4, landed + 4, landed + 5].map((tick) => ({ amount: 1, tick })));
  });

  it("kill with a burn on the tick it lands", () => {
    const { game, fighter } = clawed();
    fighter.hitpoints = 1;
    fighter.burns.start(game.ticks);
    const due = game.ticks + 4;
    while (game.ticks < due) {
      game.tick();
    }
    expect(fighter.hits.at(-1)).toMatchObject({ amount: 1, style: "burn", tick: due });
    expect(fighter.diedOn).toBe(due);
  });
});
