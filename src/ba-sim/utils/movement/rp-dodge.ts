import type { Command, HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";

// The rp lure helpers share this dodge around an rp healer that follows the player.

// how many tiles of a path the dodge checks
const DODGE_LOOKAHEAD = 10;
// a healer sprays from beside the player, so a path stays at least this far from it as it steps toward them
const SPRAY_REACH = 2;
// how far from the player to look for a tile to detour through
const DETOUR_RANGE = 8;
// the most detours in a row, since a healer in a gap between walls can turn the player back and forth forever
const MOST_DETOURS = 6;

// whether the healer can't get beside the player on this path, if it steps toward them every tick
function safeFrom(healer: Tile, path: readonly Tile[]): boolean {
  return path.slice(0, DODGE_LOOKAHEAD).every((at, i) => chebyshev(at, healer) - Math.ceil((i + 1) / 2) >= SPRAY_REACH);
}

/**
 * Returns whether the player should avoid the tile for now, e.g. one in the healer spawn's sight.
 *
 * @category Rp calls
 */
export type AvoidedTiles = (at: Tile) => boolean;

// the tile to detour through, on the shortest safe way around the healer to the end of the path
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

/**
 * The steps' latest walk or interaction, held back while its path passes the healer, and the tile to detour through.
 */
export interface Dodge {
  held: readonly Command[];
  detour: Tile | null;
  /** How many detours were picked since the held commands' path was last safe. */
  detours: number;
  /** Returns whether detours should avoid the tile. */
  readonly avoid: AvoidedTiles;
}

export const newDodge = (avoid: AvoidedTiles = () => false): Dodge => ({ held: [], detour: null, detours: 0, avoid });

// Returns the commands to send in place of the steps' commands. While the held commands' path passes the healer, that's
// a walk around it. Once the path is safe, it's the held commands again.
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

// the end of the held commands' path if it passes the healer, else null
function endPast(p: PlayerApi, held: readonly Command[], healer: Tile): Tile | null {
  const path = held.length > 0 ? p.previewSteps(...held) : [];
  return path.length > 0 && !safeFrom(healer, path) ? path.at(-1)! : null;
}

// The walk to the detour's tile, picking a new one once the player gets there. Empty while already on the way, or if
// there's no detour.
function detourStep(p: PlayerApi, dodge: Dodge, healer: Tile, end: Tile): Command[] {
  if (dodge.detour === null || sameTile(p.me.position, dodge.detour)) {
    dodge.detour = detourAround(p, healer, end, dodge.avoid);
    dodge.detours += dodge.detour === null ? 0 : 1;
  }
  const { detour } = dodge;
  const heading = detour !== null && p.me.destination !== null && sameTile(p.me.destination, detour);
  return detour === null || heading ? [] : [p.clicks.walk(detour)];
}
