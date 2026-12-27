import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { CombatCalls } from "./combat-calls";
import type { TeamMember } from "../views/game-view";

function eastDefender(attackerAt = tile(17, 44), fighterAt = tile(42, 36)) {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  const defender = game.addPlayer(tile(45, 34), "defender", new InputQueue());
  const attacker = game.addPlayer(attackerAt, "attacker", new InputQueue());
  const team: TeamMember[] = [
    { slot: 1, role: "defender", name: "Defender", player: defender },
    { slot: 2, role: "attacker", name: "Main Attacker", player: attacker },
  ];
  while (game.combat.fighter.list.length === 0) {
    game.tick();
  }
  const fighter = game.combat.fighter.list[0]!;
  fighter.target = defender;
  fighter.position = fighterAt;
  return { game, defender, team, fighter };
}

describe("combat calls", () => {
  it("calls a fighter on the player once, out of the attackers' view", () => {
    const { game, defender, team } = eastDefender();
    const calls = new CombatCalls();
    expect(calls.due(game, defender, team)).toEqual(["fe"]);
    expect(calls.due(game, defender, team)).toEqual([]);
  });

  it("makes no call with an attacker in render distance", () => {
    const { game, defender, team } = eastDefender(tile(38, 34));
    expect(new CombatCalls().due(game, defender, team)).toEqual([]);
  });

  it("waits for one the attackers can see to leave their view", () => {
    const { game, defender, team, fighter } = eastDefender(tile(17, 44), tile(31, 42));
    const calls = new CombatCalls();
    expect(calls.due(game, defender, team)).toEqual([]);
    fighter.position = tile(42, 36);
    expect(calls.due(game, defender, team)).toEqual(["fe"]);
  });
});
