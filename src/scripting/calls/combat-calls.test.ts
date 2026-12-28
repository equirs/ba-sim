import { describe, expect, it } from "vitest";
import type { CombatNpcView } from "../../ba-sim/core/api";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile, type Tile } from "../../sim/tile";
import { viewCombatNpc } from "../views/penance-view-builders";
import { CombatCalls } from "./combat-calls";
import type { TeamMember } from "../views/game-view";

function eastDefender(attackerAt = tile(17, 44)) {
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
  const view = viewCombatNpc(game, game.combat.fighter.list[0]!, () => null);
  const fighterAt = (position: Tile): CombatNpcView[] => [{ ...view, position }];
  return { defender, team, fighterAt };
}

const BY_THE_CANNON = tile(42, 36);
const BY_THE_SPAWN = tile(31, 42);

describe("combat calls", () => {
  it("calls a fighter on the player once, out of the attackers' view", () => {
    const { defender, team, fighterAt } = eastDefender();
    const calls = new CombatCalls();
    expect(calls.due(fighterAt(BY_THE_CANNON), defender, team)).toEqual(["fe"]);
    expect(calls.due(fighterAt(BY_THE_CANNON), defender, team)).toEqual([]);
  });

  it("makes no call with an attacker in render distance", () => {
    const { defender, team, fighterAt } = eastDefender(tile(38, 34));
    expect(new CombatCalls().due(fighterAt(BY_THE_CANNON), defender, team)).toEqual([]);
  });

  it("waits for one the attackers can see to leave their view", () => {
    const { defender, team, fighterAt } = eastDefender();
    const calls = new CombatCalls();
    expect(calls.due(fighterAt(BY_THE_SPAWN), defender, team)).toEqual([]);
    expect(calls.due(fighterAt(BY_THE_CANNON), defender, team)).toEqual(["fe"]);
  });
});
