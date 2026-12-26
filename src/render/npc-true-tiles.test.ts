import { describe, expect, it } from "vitest";
import type { Game } from "../sim/game";
import { RENDER_DISTANCE } from "../sim/player/render-distance";
import { testGame } from "../sim/test-game";
import { npcTrueTiles } from "./npc-true-tiles";
import { PALETTE } from "./palette";

const SHOWN = { showOutOfRender: true, fadeOutOfRender: true, hideDeadNpcs: false };
const HIDDEN = { ...SHOWN, showOutOfRender: false };

function gameWithRanger(): Game {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  for (let tick = 0; tick < 20 && game.combat.ranger.list.length === 0; tick++) {
    game.tick();
  }
  return game;
}

describe("npcTrueTiles", () => {
  it("outlines fighters in red and rangers in orange", () => {
    const game = gameWithRanger();
    const tiles = npcTrueTiles(game, game.defender, SHOWN);
    const fighter = game.combat.fighter.list[0]!;
    const ranger = game.combat.ranger.list[0]!;
    expect(tiles).toContainEqual({ tile: fighter.position, color: PALETTE.fighterTrueTile });
    expect(tiles).toContainEqual({ tile: ranger.position, color: PALETTE.rangerTrueTile });
  });

  it("leaves out penance beyond the viewer's render distance unless those show", () => {
    const game = gameWithRanger();
    const ranger = game.combat.ranger.list[0]!;
    const outline = { tile: ranger.position, color: PALETTE.rangerTrueTile };
    const { x, y } = ranger.position;
    game.defender.position = { x: x + RENDER_DISTANCE, y };
    expect(npcTrueTiles(game, game.defender, HIDDEN)).toContainEqual(outline);
    game.defender.position = { x: x + RENDER_DISTANCE + 1, y };
    expect(npcTrueTiles(game, game.defender, HIDDEN)).not.toContainEqual(outline);
    expect(npcTrueTiles(game, game.defender, SHOWN)).toContainEqual(outline);
  });

  it("leaves out dying fighters that Entity Hider hides", () => {
    const game = gameWithRanger();
    const fighter = game.combat.fighter.list[0]!;
    const outline = { tile: fighter.position, color: PALETTE.fighterTrueTile };
    fighter.diedOn = game.ticks;
    expect(npcTrueTiles(game, game.defender, SHOWN)).toContainEqual(outline);
    expect(npcTrueTiles(game, game.defender, { ...SHOWN, hideDeadNpcs: true })).not.toContainEqual(outline);
  });
});
