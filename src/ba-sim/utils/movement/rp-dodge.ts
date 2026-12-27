import type { Command, HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";

// The dodge around an rp healer that follows the player, shared by the rp lure helpers.

// how many tiles of a path the dodge checks
const DODGE_LOOKAHEAD = 10;
// a healer sprays from beside the player, so a path keeps this far off it after its steps toward the player
const SPRAY_REACH = 2;
// how far from the player the dodge looks for a tile to walk around through
const DETOUR_RANGE = 8;
// the most detours in a row, since a healer in a gap between walls can turn the player back and forth forever
const MOST_DETOURS = 6;

// whether the healer, stepping toward the player each tick, can't come beside them as they run the path
function safeFrom(healer: Tile, path: readonly Tile[]): boolean {
  return path.slice(0, DODGE_LOOKAHEAD).every((at, i) => chebyshev(at, healer) - Math.ceil((i + 1) / 2) >= SPRAY_REACH);
}

/**
 * Returns whether the player keeps off the tile for now, e.g. one the healer spawn sees.
 *
 * @category Rp calls
 */
export type AvoidedTiles = (at: Tile) => boolean;

// the tile to walk around the healer through, by the shortest safe way to the path's end
function detourAround(p: PlayerApi, healer: Tile, end: Tile, avoid: AvoidedTiles): Tile | null {
  let best: { at: Tile; cost: number } | null = null;
  for (let dx = -DETOUR_RANGE; dx <= DETOUR_RANGE; dx += 2) {
    for (let dy = -DETOUR_RANGE; dy <= DETOUR_RANGE; dy += 2) {
      const at = tile(p.me.position.x + dx, p.me.position.y + dy);
      const path = p.game.isWalkable(at) ? p.previewSteps(p.clicks.walk(at)) : [];
      const reaches = path.length > 0 && sameTile(path.at(-1)!, at);
      const cost = path.length + chebyshev(at, end);
      if (reaches && !path.some(avoid) && safeFrom(healer, path) && (best === null || cost < best.cost)) {
        best = { at, cost };
      }
    }
  }
  return best?.at ?? null;
}

export const moves = (command: Command) => command.type === "walk" || command.type === "interact";

/** The steps' latest walk or interaction, held back while it leads past the healer, and the tile walked around through. */
export interface Dodge {
  held: readonly Command[];
  detour: Tile | null;
  /** The detours picked since the held commands' path was last safe. */
  detours: number;
  /** The tiles no detour leads over. */
  readonly avoid: AvoidedTiles;
}

export const newDodge = (avoid: AvoidedTiles = () => false): Dodge => ({ held: [], detour: null, detours: 0, avoid });

// Returns the commands to send in place of the steps' commands: a walk around the healer while the held commands' path
// leads past it, then the held commands again once it doesn't.
export function dodged(
  p: PlayerApi,
  dodge: Dodge,
  sent: readonly Command[],
  healer: HealerView | undefined,
): Command[] {
  const others = sent.filter((command) => !moves(command));
  const past = healer === undefined ? null : endPast(p, dodge.held, healer.position);
  if (past === null) {
    dodge.detours = 0;
  } else if (dodge.detours < MOST_DETOURS) {
    return [...others, ...detourStep(p, dodge, healer!.position, past)];
  }
  if (dodge.detour !== null) {
    dodge.detour = null;
    return [...others, ...dodge.held];
  }
  return [...sent];
}

// the end of the held commands' path if it leads past the healer, else null
function endPast(p: PlayerApi, held: readonly Command[], healer: Tile): Tile | null {
  const path = held.length > 0 ? p.previewSteps(...held) : [];
  return path.length > 0 && !safeFrom(healer, path) ? path.at(-1)! : null;
}

// the walk to the detour's tile, picked anew once the player is there, or nothing on the way to it or without one
function detourStep(p: PlayerApi, dodge: Dodge, healer: Tile, end: Tile): Command[] {
  if (dodge.detour === null || sameTile(p.me.position, dodge.detour)) {
    dodge.detour = detourAround(p, healer, end, dodge.avoid);
    dodge.detours += dodge.detour === null ? 0 : 1;
  }
  const { detour } = dodge;
  const heading = detour !== null && p.me.destination !== null && sameTile(p.me.destination, detour);
  return detour === null || heading ? [] : [p.clicks.walk(detour)];
}
