import { describe, expect, it } from "vitest";
import type { Command } from "../commands/commands";
import { InputQueue } from "../controller";
import { Burns } from "../penance/combat-npcs/burns";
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
  it("spec for 35% with two hits and a third a tick later", () => {
    const { game, input, player, fighter } = clawed();
    input.push({ type: "toggle-spec" });
    input.push(ATTACK);
    game.tick();
    expect(player.spec.energy).toBe(65);
    // no swings after the spec
    player.interaction = null;
    game.tick();
    const landed = game.ticks;
    game.tick();
    const hits = fighter.hits.filter(({ style }) => style === "damage");
    expect(hits.map(({ tick }) => tick)).toEqual([landed, landed, landed + 1]);
  });
});

describe("burns", () => {
  // the damage by tick of burns started on the ticks
  const damageFrom = (...starts: number[]) => {
    const burns = new Burns();
    const damage = new Map<number, number>();
    for (let tick = 0; tick < 60; tick++) {
      starts.filter((start) => start === tick).forEach(() => burns.start(tick));
      const dealt = burns.damageOn(tick);
      if (dealt > 0) {
        damage.set(tick, dealt);
      }
    }
    return damage;
  };
  const total = (damage: Map<number, number>) => [...damage.values()].reduce((sum, dealt) => sum + dealt, 0);

  it("deal 1 every 4 ticks from the tick they start, 10 in all", () => {
    expect([...damageFrom(0)]).toEqual(Array.from({ length: 10 }, (_, i) => [i * 4, 1]));
  });

  it("deal their damage together, on the first one's beat", () => {
    const damage = damageFrom(0, 1);
    expect([...damage.keys()]).toEqual(Array.from({ length: 11 }, (_, i) => i * 4));
    expect([damage.get(0), damage.get(4), damage.get(36), damage.get(40)]).toEqual([1, 2, 2, 1]);
  });

  it("deal 19, 20 or 29 when several start from one spec", () => {
    expect([damageFrom(0, 0), damageFrom(0, 1), damageFrom(0, 0, 1)].map(total)).toEqual([19, 20, 29]);
  });

  it("stack up to 5", () => {
    expect(damageFrom(0, 1, 1, 1, 1, 1).get(4)).toBe(5);
  });

  it("start a new beat once the last ones have run out", () => {
    expect([...damageFrom(0, 42).keys()].slice(10)).toEqual([42, 46, 50, 54, 58]);
  });

  it("kill a tick after the damage", () => {
    const { game, fighter } = clawed();
    fighter.hitpoints = 1;
    fighter.burns.start(game.ticks + 1);
    game.tick();
    const burned = game.ticks;
    expect(fighter.hits.at(-1)).toMatchObject({ amount: 1, style: "burn", tick: burned });
    expect(fighter.diedOn).toBeNull();
    game.tick();
    expect(fighter.diedOn).toBe(burned + 1);
  });
});
