import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { tile } from "../sim/tile";
import { PALETTE } from "./palette";
import { indicatedTiles, teammateTiles, type TileStyle } from "./tile-indicators";

describe("teammateTiles", () => {
  it("outlines each teammate's true tile in their role's color, leaving out the player", () => {
    const { game } = testGame();
    const healer = game.addPlayer(tile(30, 30), "healer", new InputQueue());
    game.addPlayer(tile(31, 30), "collector", new InputQueue());
    expect(teammateTiles(game, healer)).toEqual([
      { tile: tile(33, 16), color: PALETTE.defenderTile },
      { tile: tile(31, 30), color: PALETTE.collectorTile },
    ]);
  });
});

const style = (a: number): TileStyle => ({
  border: { r: 79, g: 240, b: 255, a },
  fill: { r: 0, g: 0, b: 0, a: 0 },
  width: 2,
  corners: true,
  cornerSize: 5,
});

describe("indicatedTiles", () => {
  it("lists hovered, destination, teammates in the true tile's style with role colors, then the true tile", () => {
    const { game } = testGame();
    const player = game.participants[0]!.player;
    game.addPlayer(tile(31, 30), "collector", new InputQueue());
    const section = { highlight: true, style: style(200) };
    const tiles = indicatedTiles({
      game,
      player,
      preview: { destination: tile(40, 40), landings: [], steps: [] },
      hoveredTile: tile(20, 20),
      tileIndicators: { hovered: section, destination: section, trueTile: section, teammates: true },
      pathMarkers: null,
    });
    expect(tiles.map(({ tile: t }) => t)).toEqual([tile(20, 20), tile(40, 40), tile(31, 30), player.position]);
    expect(tiles[2]?.style).toEqual({
      ...style(200),
      border: { r: 255, g: 224, b: 42, a: 200 },
      fill: { r: 255, g: 224, b: 42, a: 0 },
    });
  });

  it("leaves out sections that are off, and everything while the plugin is off", () => {
    const { game } = testGame();
    const player = game.participants[0]!.player;
    const preview = { destination: null, landings: [], steps: [] };
    const frame = { game, player, preview, hoveredTile: tile(20, 20), pathMarkers: null };
    const off = { highlight: false, style: style(255) };
    const on = { highlight: true, style: style(255) };
    const options = { hovered: off, destination: on, trueTile: on, teammates: false };
    expect(indicatedTiles({ ...frame, tileIndicators: options }).map(({ tile: t }) => t)).toEqual([player.position]);
    expect(indicatedTiles({ ...frame, tileIndicators: null })).toEqual([]);
  });

  it("puts Path Markers' landings under the indicators, in its own style", () => {
    const { game } = testGame();
    const player = game.participants[0]!.player;
    const path = style(30);
    const tiles = indicatedTiles({
      game,
      player,
      preview: { destination: null, landings: [tile(34, 16), tile(35, 17)], steps: [] },
      hoveredTile: null,
      tileIndicators: null,
      pathMarkers: path,
    });
    expect(tiles).toEqual([
      { tile: tile(34, 16), style: path },
      { tile: tile(35, 17), style: path },
    ]);
  });
});
