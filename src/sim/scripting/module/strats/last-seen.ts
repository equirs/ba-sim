import type { PlayerApi, ScriptSteps, Tile } from "../core/api";
import { sameTile } from "../core/tile";
import { healersOut } from "./wave-end";

/** Returns how much of the called food a healer has eaten, as last seen, or 0 if the player never saw it. */
export function foodsEaten(h: PlayerApi, healerId: number): number {
  const healer = h.game.healers.find(({ id }) => id === healerId) ?? h.game.lastSeenHealer(healerId)?.healer;
  return healer?.foodsEaten ?? 0;
}

export function isLiving(h: PlayerApi, healerId: number): boolean {
  return h.game.healers.some((healer) => healer.id === healerId && !healer.dying);
}

// Whether the healer spawned and died, or isn't where the player last saw it. Healers spawn in id order.
export function hasDied(h: PlayerApi, healerId: number): boolean {
  if (healerId > healersOut(h) || isLiving(h, healerId)) {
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
