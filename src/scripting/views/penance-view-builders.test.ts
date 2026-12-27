import { describe, expect, it } from "vitest";
import { firstHealer, hiddenDefender } from "../../sim/penance/healers/healer-test-game";
import { Runner } from "../../sim/penance/runners/runner";
import { tile } from "../../sim/tile";
import { playerSearchOn } from "../../ba-sim/utils/healer/healer-search";
import { viewHealer } from "./penance-view-builders";

describe("healer views", () => {
  it("show the last spray, which times the search for a player", () => {
    const game = hiddenDefender();
    const healer = firstHealer(game);
    healer.position = tile(41, 39);
    const runner = new Runner(1, tile(42, 39), 5);
    game.runners.add(runner);
    healer.target = { kind: "runner", runner };
    healer.lastSprayed = "player";
    expect(viewHealer(game, healer).sprayed).toBeNull();
    game.tick();
    const sprayedOn = game.ticks;
    const view = viewHealer(game, healer);
    expect(view.sprayed).toEqual({ kind: "runner", tick: sprayedOn });
    expect(playerSearchOn(view)).toBe(sprayedOn + 3);
    game.defender.position = tile(42, 41);
    while (game.ticks < sprayedOn + 3) {
      expect(healer.target).toBeNull();
      game.tick();
    }
    expect(healer.target).toEqual({ kind: "player", player: game.defender });
  });
});
