import { argbOf, rgbaOf } from "../markers/marker-color";
import type { Game, Role } from "../sim/game";
import type { Player } from "../sim/player/player";
import type { MovementPreview } from "../sim/player/prediction";
import type { Tile } from "../sim/tile";
import { PALETTE } from "./palette";
import type { Rgba } from "./view";

/** How Tile Indicators draws one kind of tile, as RuneLite's settings and Corner Tile Indicators' corners set it. */
export interface TileStyle {
  readonly border: Rgba;
  readonly fill: Rgba;
  /** The border's width in pixels. */
  readonly width: number;
  /** Whether the border draws only at the corners. */
  readonly corners: boolean;
  /** How many times shorter than an edge each corner's lines are. */
  readonly cornerSize: number;
}

export interface TileSection {
  readonly highlight: boolean;
  readonly style: TileStyle;
}

/**
 * The Tile Indicators plugin's settings. Teammate true tiles take the true tile's style, with their role's color for the
 * border and fill.
 */
export interface TileIndicatorOptions {
  readonly hovered: TileSection;
  readonly destination: TileSection;
  readonly trueTile: TileSection;
  readonly teammates: boolean;
}

/** A tile and how to draw it. */
export interface IndicatedTile {
  readonly tile: Tile;
  readonly style: TileStyle;
}

/** What decides the tiles to indicate. */
export interface IndicatorFrame {
  readonly game: Game;
  readonly player: Player;
  readonly preview: MovementPreview;
  readonly hoveredTile: Tile | null;
  readonly tileIndicators: TileIndicatorOptions | null;
  /** The Path Markers style, or null while that plugin is off. */
  readonly pathMarkers: TileStyle | null;
}

/**
 * Returns the tiles to draw: Path Markers' coming landings under Tile Indicators' tiles, which follow RuneLite's order of
 * hovered, destination, then true tiles.
 */
export function indicatedTiles(frame: IndicatorFrame): IndicatedTile[] {
  const { preview, pathMarkers } = frame;
  const landings = pathMarkers === null ? [] : preview.landings.map((tile) => ({ tile, style: pathMarkers }));
  return [...landings, ...tileIndicatorTiles(frame)];
}

function tileIndicatorTiles({ game, player, preview, hoveredTile, tileIndicators }: IndicatorFrame): IndicatedTile[] {
  if (tileIndicators === null) {
    return [];
  }
  const { hovered, destination, trueTile, teammates } = tileIndicators;
  const shown = (section: TileSection, t: Tile | null) =>
    section.highlight && t !== null ? [{ tile: t, style: section.style }] : [];
  const roleStyle = (color: string) => ({
    ...trueTile.style,
    border: rgbaOf(argbOf(color, trueTile.style.border.a)),
    fill: rgbaOf(argbOf(color, trueTile.style.fill.a)),
  });
  return [
    ...shown(hovered, hoveredTile),
    ...shown(destination, preview.destination),
    ...(teammates ? teammateTiles(game, player).map(({ tile, color }) => ({ tile, style: roleStyle(color) })) : []),
    ...shown(trueTile, player.position),
  ];
}

/** Each role's color, as its icon on the players' models. */
export const ROLE_COLORS: Readonly<Record<Role, string>> = {
  attacker: PALETTE.attackerTile,
  defender: PALETTE.defenderTile,
  healer: PALETTE.healerTile,
  collector: PALETTE.collectorTile,
};

/** A teammate's true tile, in their role's color. */
export interface TeammateTile {
  readonly tile: Tile;
  readonly color: string;
}

/** Returns the true tiles of the player's teammates. */
export function teammateTiles(game: Game, player: Player): TeammateTile[] {
  return game.participants
    .filter((participant) => participant.player !== player)
    .map(({ player: teammate, role }) => ({ tile: teammate.position, color: ROLE_COLORS[role] }));
}
