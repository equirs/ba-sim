import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { EscapeCalls } from "./escape-calls";

function defenderWithRunner(runnerY: number) {
  const { game } = testGame({ spawnCombatNpcs: false, spawnHealers: false });
  const defender = game.addPlayer(tile(45, 34), "defender", new InputQueue());
  while (game.runners.list.length === 0) {
    game.tick();
  }
  const runner = game.runners.list[0]!;
  runner.position = tile(45, runnerY);
  return { game, defender, runner };
}

describe("escape calls", () => {
  it("calls a runner far south once", () => {
    const { game, defender } = defenderWithRunner(21);
    const calls = new EscapeCalls();
    expect(calls.due(game, defender)).toEqual(["raa"]);
    expect(calls.due(game, defender)).toEqual([]);
  });

  it("makes no call for a runner that can still turn back", () => {
    const { game, defender } = defenderWithRunner(22);
    expect(new EscapeCalls().due(game, defender)).toEqual([]);
  });

  it("makes no call for a runner out of view", () => {
    const { game, defender } = defenderWithRunner(18);
    expect(new EscapeCalls().due(game, defender)).toEqual([]);
  });
});
