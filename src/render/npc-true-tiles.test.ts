import { describe, expect, it } from "vitest";
import { testGame } from "../sim/test-game";
import { npcTrueTiles } from "./npc-true-tiles";
import { PALETTE } from "./palette";

describe("npcTrueTiles", () => {
  it("outlines fighters in red and rangers in orange", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    for (let tick = 0; tick < 20 && game.combat.ranger.list.length === 0; tick++) {
      game.tick();
    }
    const tiles = npcTrueTiles(game);
    const fighter = game.combat.fighter.list[0]!;
    const ranger = game.combat.ranger.list[0]!;
    expect(tiles).toContainEqual({ tile: fighter.position, color: PALETTE.fighterTrueTile });
    expect(tiles).toContainEqual({ tile: ranger.position, color: PALETTE.rangerTrueTile });
  });
});
