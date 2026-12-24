import type { Footprint, MarkedShape, ModelHighlight, Rgba } from "../render/view";
import type { Game } from "../sim/game";
import { targetTile } from "../sim/commands/target-tiles";
import { rgbaOf } from "./marker-color";
import type { MarkableObject, MarkStyle, ObjectMark } from "./object-markers";

// RuneLite's hull fill when a mark has none
const HULL_FILL: Rgba = { r: 0, g: 0, b: 0, a: 50 };
// clickboxes and tiles without a fill take the border color at this fraction of its alpha
const FILL_ALPHA_DIVISOR = 12;
// the tile border never gets wider than this
const MAX_TILE_BORDER = 2;

/** The Object Markers plugin's settings. Colors are "#AARRGGBB". */
export interface ObjectMarkerSettings {
  /** The styles marks without their own styles draw in. */
  readonly styles: readonly MarkStyle[];
  readonly markerColor: string;
  readonly fillColor: string | null;
  readonly borderWidth: number;
  readonly outlineFeather: number;
}

/** What the marks draw: shapes over the scene, and outlines around models. */
export interface MarkedDrawing {
  readonly shapes: MarkedShape[];
  readonly outlines: ModelHighlight[];
}

/** Returns what the marks draw, in the order RuneLite's ObjectIndicatorsOverlay draws them. */
export function markedDrawing(marks: readonly ObjectMark[], settings: ObjectMarkerSettings, game: Game): MarkedDrawing {
  const shapes: MarkedShape[] = [];
  const outlines: ModelHighlight[] = [];
  const { borderWidth } = settings;
  for (const mark of marks) {
    const target = mark.object;
    const border = rgbaOf(mark.borderColor ?? settings.markerColor);
    const ownFill = mark.fillColor === null ? null : rgbaOf(mark.fillColor);
    const fill = ownFill ?? { ...border, a: Math.floor(border.a / FILL_ALPHA_DIVISOR) };
    const footprint = footprintOf(game, target);
    const styles = mark.styles.length > 0 ? mark.styles : settings.styles;
    if (styles.includes("hull")) {
      shapes.push({ target, style: "hull", footprint, border, fill: ownFill ?? HULL_FILL, width: borderWidth });
    }
    if (styles.includes("outline")) {
      outlines.push({ target, color: border, width: Math.trunc(borderWidth), feather: settings.outlineFeather });
    }
    if (styles.includes("clickbox")) {
      shapes.push({ target, style: "clickbox", footprint, border, fill, width: borderWidth });
    }
    if (styles.includes("tile")) {
      const width = Math.min(borderWidth, MAX_TILE_BORDER);
      shapes.push({ target, style: "tile", footprint, border, fill, width });
    }
  }
  return { shapes, outlines };
}

// the sim places machines, traps and hoppers on one tile each
function footprintOf(game: Game, target: MarkableObject): Footprint {
  return target.kind === "object"
    ? { tile: target.tile, width: target.width, height: target.height }
    : { tile: targetTile(game, target), width: 1, height: 1 };
}
