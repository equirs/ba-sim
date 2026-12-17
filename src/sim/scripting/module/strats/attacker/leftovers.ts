import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { FIGHTER_SPAWN } from "../../tiles";
import { combatCleared } from "../penance/combat-npcs";
import type { OffLimits } from "./off-limits";

// ticks a teammate's splat still shows where a fighter or ranger is
const RECENT_HIT = 10;
// how close to the spawn counts as having looked there
const SPAWN_LOOKED = 3;

/** Returns whether fighters or rangers are left to kill, none still to spawn and none alive in view. */
export function leftoversOutOfView(a: PlayerApi): boolean {
  return a.game.combatNpcsToSpawn === 0 && !combatCleared(a) && a.game.combatNpcs.every(({ dying }) => dying);
}

/**
 * Walks a step of the search for fighters and rangers out of view: to the teammate who took a penance hit most
 * lately, else to the spawn they roam around, else to the farthest teammate who isn't an attacker. A walk that would
 * land on an off-limits tile waits instead.
 */
export function* searchForLeftovers(a: PlayerApi, offLimits?: OffLimits): ScriptSteps {
  const to = searchTile(a);
  const heading = a.me.destination !== null && sameTile(a.me.destination, to);
  const landings = a.previewLandings(a.clicks.walk(to));
  const blocked = offLimits !== undefined && landings.some((t, i) => offLimits(a, t, i + 1));
  yield* sameTile(a.me.position, to) || heading || blocked ? a.wait() : a.send(a.clicks.walk(to));
}

function searchTile(a: PlayerApi): Tile {
  const others = [...a.game.players("defender"), ...a.game.players("healer"), ...a.game.players("collector")];
  const hitOn = (hits: readonly { landedOn: number; poison: boolean }[]) =>
    Math.max(-Infinity, ...hits.filter(({ poison }) => !poison).map(({ landedOn }) => landedOn));
  const hit = [...others, ...a.game.players("attacker").filter(({ slot }) => slot !== a.me.slot)]
    .filter(({ hitsplats }) => a.tick - hitOn(hitsplats) <= RECENT_HIT)
    .sort((p, q) => hitOn(q.hitsplats) - hitOn(p.hitsplats))[0];
  if (hit !== undefined) {
    return hit.position;
  }
  if (chebyshev(a.me.position, FIGHTER_SPAWN) > SPAWN_LOOKED) {
    return FIGHTER_SPAWN;
  }
  const farthest = others.sort(
    (p, q) => chebyshev(a.me.position, q.position) - chebyshev(a.me.position, p.position),
  )[0];
  return farthest?.position ?? FIGHTER_SPAWN;
}
