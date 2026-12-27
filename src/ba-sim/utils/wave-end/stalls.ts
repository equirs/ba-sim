import type { PlayerApi, StallName } from "../../core/api";
import { tile } from "../../core/tile";
import { isCapeStall, STALL_TICKS } from "../../mechanics";

const ALL_CAPES = (Object.keys(STALL_TICKS) as StallName[])
  .filter(isCapeStall)
  .sort((a, b) => STALL_TICKS[a] - STALL_TICKS[b]);

/**
 * Returns the skillcapes the player can emote now, worn or in the inventory, from the shortest stall to the longest.
 * The achievement cape only counts if there's room for its emote.
 *
 * @example
 * ```ts
 * // the shortest cape that holds the check for 10 ticks
 * const cape = heldCapes(a).find((name) => STALL_TICKS[name] >= 10);
 * ```
 *
 * @category Stalling
 */
export function heldCapes(p: PlayerApi): StallName[] {
  const { x, y } = p.me.position;
  const roomSouth = p.game.isWalkable(tile(x, y - 1)) && p.game.isWalkable(tile(x, y - 2));
  return ALL_CAPES.filter((name) => p.me.canStall(name) && (name !== "achievement-cape" || roomSouth));
}
