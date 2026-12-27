import type { HealerView, PlayerApi, Role, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";

/** Returns whether the healer is lured onto the player standing on the tile. */
export function luredOnto({ target }: HealerView, at: Tile): boolean {
  return target?.kind === "player" && sameTile(target.position, at);
}

/**
 * Returns whether the healer is lured onto the player.
 *
 * @category Healer targets
 */
export function followsMe(p: PlayerApi, healer: HealerView): boolean {
  return luredOnto(healer, p.me.position);
}

/**
 * Returns whether the healer is lured onto a teammate in the role.
 *
 * @category Healer targets
 */
export function luredOntoRole(p: PlayerApi, healer: HealerView, role: Role): boolean {
  return p.game.players(role).some(({ position }) => luredOnto(healer, position));
}

// a runner this close can still relure a healer with no target, which searches for runners within 5 tiles
const RELURE_RANGE = 7;

/**
 * Returns whether the healer has no target and no runner is close enough to relure it, e.g. one wandering south of the
 * cannon or by the dispenser. The healer player only has to go out of their way for these.
 *
 * @category Healer targets
 */
export function isNarnia(p: PlayerApi, healer: HealerView): boolean {
  const relurable = p.game.runners.some(
    ({ position, dying }) => !dying && chebyshev(position, healer.position) <= RELURE_RANGE,
  );
  return !healer.dying && !healer.zombie && healer.target === null && !relurable;
}
