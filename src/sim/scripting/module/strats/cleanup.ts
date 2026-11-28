import type { PlayerApi, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile } from "../core/tile";
import { combatCleared } from "./combat-npcs";
import { attackOnce } from "./fighting";

// a tile short of the bows' 10, so an npc stepping away can't pull the player off the tile
const SAFE_RANGE = 9;

/**
 * Shoots any fighter or ranger in range from the tile, walking back onto it after each shot, until none is left or the
 * time comes. It waits on the tile for ones out of view. Only the last one alive gets the dark bow, since its attacks are slow, and the rest the 3rd age bow (user).
 * The tile may change each tick, e.g. to keep out of a healer's way.
 *
 * @example
 * ```ts
 * yield* cleanUpFrom(d, tile(36, 31), 59.4);
 * ```
 */
export function* cleanUpFrom(a: PlayerApi, spotNow: Tile | (() => Tile), until: number): ScriptSteps {
  const living = () => a.game.combatNpcs.filter(({ dying }) => !dying);
  const dying = () => a.game.combatNpcs.length - living().length;
  while (!combatCleared(a) && a.time < until) {
    const spot = typeof spotNow === "function" ? spotNow() : spotNow;
    const target = living().find(({ position }) => chebyshev(position, a.me.position) <= SAFE_RANGE);
    const last = a.game.combatNpcsLeft - dying() === 1;
    if (target !== undefined && sameTile(a.me.position, spot)) {
      yield* attackOnce(a, target, { loadout: last ? "dark-bow" : "bow" });
      yield* a.send(a.clicks.walk(spot));
    } else {
      const heading = a.me.destination !== null && sameTile(a.me.destination, spot);
      yield* sameTile(a.me.position, spot) || heading ? a.wait() : a.send(a.clicks.walk(spot));
    }
  }
}
