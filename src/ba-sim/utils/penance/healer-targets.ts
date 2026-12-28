import type { HealerView, PlayerApi, Role, Slot, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { likelyTarget } from "./target-guesses";
import type { TargetingNpc } from "./target-suspects";

/** Returns whether the npc seems to be lured onto a player standing on the tile. */
export function luredOnto(p: PlayerApi, npc: TargetingNpc, at: Tile): boolean {
  const on = luredTo(p, npc);
  return on !== null && sameTile(on, at);
}

/**
 * Returns the tile of the player the npc seems to target, or null if it doesn't seem to target one.
 *
 * @category Npc targets
 */
export function luredTo(p: PlayerApi, npc: TargetingNpc): Tile | null {
  const target = likelyTarget(p, npc);
  return target?.kind === "player" ? target.position : null;
}

/**
 * Returns the slot of the player the npc seems to target, or null if it doesn't seem to target one.
 *
 * @category Npc targets
 */
export function targetSlot(p: PlayerApi, npc: TargetingNpc): Slot | null {
  const target = likelyTarget(p, npc);
  return target?.kind === "player" ? target.slot : null;
}

/**
 * Returns whether the npc seems to be lured onto the player, as {@link likelyTarget} guesses.
 *
 * @category Npc targets
 */
export function followsMe(p: PlayerApi, npc: TargetingNpc): boolean {
  return luredOnto(p, npc, p.me.position);
}

/**
 * Returns whether the npc seems to be lured onto a teammate in the role, as {@link likelyTarget} guesses.
 *
 * @category Npc targets
 */
export function luredOntoRole(p: PlayerApi, npc: TargetingNpc, role: Role): boolean {
  return p.game.players(role).some(({ position }) => luredOnto(p, npc, position));
}

// a runner this close can still relure a healer with no target, which searches for runners within 5 tiles
const RELURE_RANGE = 7;

/**
 * Returns whether the healer is wandering: it doesn't seem to have a target, and no runner is close enough for it to
 * relure onto, e.g. one south of the cannon or by the dispenser.
 *
 * @category Npc targets
 */
export function isWandering(p: PlayerApi, healer: HealerView): boolean {
  const relurable = p.game.runners.some(
    ({ position, dying }) => !dying && chebyshev(position, healer.position) <= RELURE_RANGE,
  );
  return !healer.dying && !healer.zombie && likelyTarget(p, healer) === null && !relurable;
}

// far enough ahead for a wandering healer to keep walking
const WANDER_STEPS = 15;

/**
 * Returns the tile the healer seems to be walking to: the one beside its likely target, or far ahead if it's wandering.
 * That's its own tile if it stands still.
 *
 * @category Npc targets
 */
export function healerHeading(p: PlayerApi, healer: HealerView): Tile {
  const { position, nextPosition } = healer;
  const target = likelyTarget(p, healer);
  if (target === null) {
    const ahead = (at: number, next: number) => at + (next - at) * WANDER_STEPS;
    return tile(ahead(position.x, nextPosition.x), ahead(position.y, nextPosition.y));
  }
  return sameTile(target.position, position) ? position : nearestSide(position, target.position);
}

/** Returns the side of the target closest to the healer, where it can spray from. */
export function nearestSide(from: Tile, { x, y }: Tile): Tile {
  const distance = (at: Tile) => (at.x - from.x) ** 2 + (at.y - from.y) ** 2;
  const sides = [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
  return sides.reduce((best, side) => (distance(side) < distance(best) ? side : best));
}
