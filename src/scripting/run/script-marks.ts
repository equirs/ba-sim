import { tile, type Tile } from "../../sim/tile";

/** How a script's mark looks. */
export interface MarkLook {
  readonly label: string;
  /** CSS hex, e.g. "#ffff00". */
  readonly color: string;
}

/** A tile a script marked or unmarked, with the last tick that had finished then. */
export interface MarkChange {
  readonly tick: number;
  readonly tile: Tile;
  /** Null when the script unmarked the tile. */
  readonly look: MarkLook | null;
}

/** A tile a script has marked. */
export interface ScriptMark extends MarkLook {
  readonly tile: Tile;
}

const DEFAULT_COLOR = "#ffff00";
const MAX_LABEL = 40;

/** Returns the change a mark call makes. Throws if `at` isn't a tile, since a sandboxed script can pass anything. */
export function markChange(tick: number, at: unknown, look: { label?: unknown; color?: unknown } | null): MarkChange {
  const { x, y } = (typeof at === "object" && at !== null ? at : {}) as Record<string, unknown>;
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    throw new Error(`not a tile: ${JSON.stringify(at)}`);
  }
  const label = typeof look?.label === "string" ? look.label.slice(0, MAX_LABEL) : "";
  const color = typeof look?.color === "string" && /^#[0-9a-f]{6}$/i.test(look.color) ? look.color : DEFAULT_COLOR;
  return { tick, tile: tile(x as number, y as number), look: look === null ? null : { label, color } };
}

/** Returns the marks the changes leave once the tick has finished, or none from the tick the script ended on. */
export function marksAt(changes: readonly MarkChange[], tick: number, endTick: number | null): ScriptMark[] {
  if (endTick !== null && tick >= endTick) {
    return [];
  }
  const marks = new Map<string, ScriptMark>();
  for (const change of changes.filter((each) => each.tick <= tick)) {
    const key = `${change.tile.x},${change.tile.y}`;
    marks.delete(key);
    if (change.look !== null) {
      marks.set(key, { tile: change.tile, ...change.look });
    }
  }
  return [...marks.values()];
}
