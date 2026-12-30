import { describe, expect, it } from "vitest";
import { InputQueue } from "../../controller";
import { testGame } from "../../test-game";
import { tile, type Tile } from "../../tile";

const NEXT_PICK = 20;

// a fighter that targets a player, a tick after its spawn
function fighterBeside(at: Tile, playerAt: Tile) {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  const input = new InputQueue();
  const player = game.addPlayer(playerAt, "attacker", input);
  while (game.ticks < 11) {
    game.tick();
  }
  const fighter = game.combat.fighter.list[0]!;
  fighter.position = at;
  fighter.target = player;
  const untilNextPick = () => {
    while (game.ticks < NEXT_PICK - 1) {
      game.tick();
    }
  };
  return { game, input, player, fighter, untilNextPick };
}

describe("a fighter diagonal to its target", () => {
  it.each([tile(27, 31), tile(27, 33)])("can't follow a player off the open tile that only blocks penance", (to) => {
    const { game, input, player, fighter, untilNextPick } = fighterBeside(tile(26, 32), tile(27, 32));
    input.push({ type: "walk", target: to });
    game.tick();
    expect(player.position).toEqual(to);
    const { attackedOn } = fighter;
    untilNextPick();
    expect(fighter.position).toEqual(tile(26, 32));
    expect(fighter.attackedOn).toBe(attackedOn);
  });

  it("stays put behind another player", () => {
    const { game, fighter, untilNextPick } = fighterBeside(tile(26, 41), tile(27, 40));
    game.addPlayer(tile(27, 41), "collector", new InputQueue());
    untilNextPick();
    expect(fighter.position).toEqual(tile(26, 41));
    expect(fighter.attackedOn).toBeNull();
  });
});
