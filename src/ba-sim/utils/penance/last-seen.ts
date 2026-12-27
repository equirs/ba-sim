import type { HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";

/**
 * Returns how much of the called food the player has seen the healer eat, or 0 if they never saw it.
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
 * Returns how many tiles away the living healer is from the player, counting diagonal steps as 1, or Infinity if it
 * isn't in view.
 *
 * @category Finding penance
 */
export function distanceTo(p: PlayerApi, healerId: number): number {
  const healer = livingHealer(p, healerId);
  return healer === undefined ? Infinity : chebyshev(healer.position, p.me.position);
}

/**
 * Returns whether the healer with the spawn order is in view and alive.
 *
 * @category Finding penance
 */
export function isLiving(h: PlayerApi, healerId: number): boolean {
  return livingHealer(h, healerId) !== undefined;
}

/**
 * Returns whether the healer has spawned and is probably dead: the player saw it dying, never saw it, or is standing
 * where they last saw it and it's gone.
 *
 * @category Finding penance
 */
export function hasDied(h: PlayerApi, healerId: number): boolean {
  if (healerId > h.game.healersOut || isLiving(h, healerId)) {
    return false;
  }
  const last = h.game.lastSeenHealer(healerId)?.healer;
  return last === undefined || last.dying || sameTile(h.me.position, last.position);
}

// where the player last saw the healer, if it's out of view and was alive then
function lastSeenTile(h: PlayerApi, healerId: number): Tile | null {
  const last = h.game.lastSeenHealer(healerId)?.healer;
  return last === undefined || last.dying || isLiving(h, healerId) ? null : last.position;
}

// spends a tick walking toward the tile where the player last saw the healer, which is out of view now
export function* lookWhereLastSeen(h: PlayerApi, healerId: number): ScriptSteps {
  const last = lastSeenTile(h, healerId);
  const heading = last !== null && sameTile(h.me.destination ?? h.me.position, last);
  yield* last === null || heading ? h.wait() : h.startWalking(last);
}
