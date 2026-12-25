import type { AttackerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { EAST_CANNON_APPROACH, FIGHTER_SPAWN, HEALER_DISPENSER, TRAIL } from "../../tiles";
import { heardChat } from "../calls/chat-calls";
import { combatCleared } from "../penance/combat-npcs";
import type { OffLimits } from "./off-limits";

// ticks a teammate's splat still shows where a fighter or ranger is
const RECENT_HIT = 10;
// how close to a lookout counts as having looked from it
const LOOKED = 3;
// how far a player sees other players and npcs
const VIEW = 15;
// a teammate's call of a fighter or ranger that took them as its target out of the attackers' view
const EAST_CALL = /^[fr]e$/i;
// between them, these see the arena east of the fighter spawn and its north end
const EAST_LOOKOUTS = [TRAIL, EAST_CANNON_APPROACH];
// sees the south end, where few leftovers stray
const SOUTH_LOOKOUT = HEALER_DISPENSER;

/** Returns whether fighters or rangers are left to kill, none still to spawn and none alive in view. */
export function leftoversOutOfView(a: AttackerApi): boolean {
  return a.game.combatNpcsToSpawn === 0 && !combatCleared(a) && a.game.combatNpcs.every(({ dying }) => dying);
}

/**
 * A search for fighters and rangers out of view: to a teammate in view who took a penance hit lately, else from
 * lookouts in turn. A teammate's "Fe" or "Re" puts the east lookouts before the fighter spawn.
 */
export class LeftoverSearch {
  readonly #a: AttackerApi;
  readonly #looked: Tile[] = [];

  constructor(a: AttackerApi) {
    this.#a = a;
  }

  /** Walks a step of the search. A walk that would land on an off-limits tile waits instead. */
  *step(offLimits?: OffLimits): ScriptSteps {
    const a = this.#a;
    const to = this.#searchTile();
    const heading = a.me.destination !== null && sameTile(a.me.destination, to);
    const landings = a.previewLandings(a.clicks.walk(to));
    const blocked = offLimits !== undefined && landings.some((t, i) => offLimits(a, t, i + 1));
    yield* sameTile(a.me.position, to) || heading || blocked ? a.wait() : a.send(a.clicks.walk(to));
  }

  #searchTile(): Tile {
    return this.#hitTeammate() ?? this.#nextLookout();
  }

  #hitTeammate(): Tile | undefined {
    const a = this.#a;
    const hitOn = (hits: readonly { landedOn: number; poison: boolean }[]) =>
      Math.max(-Infinity, ...hits.filter(({ poison }) => !poison).map(({ landedOn }) => landedOn));
    const roles = ["defender", "healer", "collector", "attacker"] as const;
    return roles
      .flatMap((role) => a.game.players(role))
      .filter(({ slot, position }) => slot !== a.me.slot && chebyshev(a.me.position, position) <= VIEW)
      .filter(({ hitsplats }) => a.tick - hitOn(hitsplats) <= RECENT_HIT)
      .sort((p, q) => hitOn(q.hitsplats) - hitOn(p.hitsplats))[0]?.position;
  }

  // the first lookout not looked from yet, starting over once all have been
  #nextLookout(): Tile {
    const a = this.#a;
    const called = heardChat(a, EAST_CALL, { mine: false });
    const lookouts = called
      ? [...EAST_LOOKOUTS, FIGHTER_SPAWN, SOUTH_LOOKOUT]
      : [FIGHTER_SPAWN, ...EAST_LOOKOUTS, SOUTH_LOOKOUT];
    const here = lookouts.find((at) => chebyshev(a.me.position, at) <= LOOKED);
    if (here !== undefined && !this.#looked.some((at) => sameTile(at, here))) {
      this.#looked.push(here);
    }
    const next = lookouts.find((at) => !this.#looked.some((looked) => sameTile(looked, at)));
    if (next !== undefined) {
      return next;
    }
    this.#looked.length = 0;
    return lookouts[0]!;
  }
}
