import type { HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";

/**
 * Returns how much of the called food a healer has eaten, as last seen, or 0 if the player never saw it.
 *
 * @category Poison and deaths
 */
export function foodsEaten(h: PlayerApi, healerId: number): number {
  const healer = h.game.healer(healerId) ?? h.game.lastSeenHealer(healerId)?.healer;
  return healer?.foodsEaten ?? 0;
}

/**
 * Returns the living healer with the spawn order, if in view.
 *
 * @category Finding penance
 */
export function livingHealer(p: PlayerApi, id: number): HealerView | undefined {
  const healer = p.game.healer(id);
  return healer?.dying === false ? healer : undefined;
}

/**
 * Returns how many king moves the living healer is from the player, or Infinity if none is in view.
 *
 * @category Finding penance
 */
export function distanceTo(p: PlayerApi, healerId: number): number {
  const healer = livingHealer(p, healerId);
  return healer === undefined ? Infinity : chebyshev(healer.position, p.me.position);
}

/** @category Finding penance */
export function isLiving(h: PlayerApi, healerId: number): boolean {
  return livingHealer(h, healerId) !== undefined;
}

// Whether the healer spawned and died, or isn't where the player last saw it. Healers spawn in id order.
/** @category Finding penance */
export function hasDied(h: PlayerApi, healerId: number): boolean {
  if (healerId > h.game.healersOut || isLiving(h, healerId)) {
    return false;
  }
  const last = h.game.lastSeenHealer(healerId)?.healer;
  return last === undefined || last.dying || sameTile(h.me.position, last.position);
}

// the healer's last seen tile while it's out of view, alive as last seen
function lastSeenTile(h: PlayerApi, healerId: number): Tile | null {
  const last = h.game.lastSeenHealer(healerId)?.healer;
  return last === undefined || last.dying || isLiving(h, healerId) ? null : last.position;
}

// a tick toward the tile the player last saw the healer on, out of view now
export function* lookWhereLastSeen(h: PlayerApi, healerId: number): ScriptSteps {
  const last = lastSeenTile(h, healerId);
  const heading = last !== null && sameTile(h.me.destination ?? h.me.position, last);
  yield* last === null || heading ? h.wait() : h.send(h.clicks.walk(last));
}
