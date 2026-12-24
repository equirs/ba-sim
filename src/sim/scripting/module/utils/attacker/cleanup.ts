import type { CombatNpcView, AttackerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { combatCleared, lastPenanceLeft } from "../penance/combat-npcs";
import { attackOnce, fightOne } from "./fighting";
import { AttackSpots } from "./off-limits";

// a tile short of the bows' 10, so an npc stepping away can't pull the player off the tile
const SAFE_RANGE = 9;

/**
 * Shoots any fighter or ranger in range from the tile, walking back onto it after each shot, until none is left or the
 * time comes. It waits on the tile for ones out of view. Only the last one alive gets the dark bow, since its attacks
 * are slow, and the rest the 3rd age bow. The tile may change each tick, e.g. to keep out of a healer's way.
 *
 * @example
 * ```ts
 * yield* cleanUpFrom(a, tile(36, 31), 59.4);
 * ```
 *
 * @category Whole fights
 */
export function* cleanUpFrom(a: AttackerApi, spotNow: Tile | (() => Tile), until: number): ScriptSteps {
  const living = () => a.game.combatNpcs.filter(({ dying }) => !dying);
  while (!combatCleared(a) && a.time < until) {
    const spot = typeof spotNow === "function" ? spotNow() : spotNow;
    const target = living().find(({ position }) => chebyshev(position, a.me.position) <= SAFE_RANGE);
    const last = lastPenanceLeft(a);
    if (target !== undefined && sameTile(a.me.position, spot)) {
      yield* attackOnce(a, target, { loadout: last ? "dark-bow" : "bow" });
      yield* a.send(a.clicks.walk(spot));
    } else {
      const heading = a.me.destination !== null && sameTile(a.me.destination, spot);
      yield* sameTile(a.me.position, spot) || heading ? a.wait() : a.send(a.clicks.walk(spot));
    }
  }
}

/**
 * Waits until `until` holds, and dark bows any fighter or ranger in reach that isn't targeting an attacker, e.g. while
 * the main waits to lure fresh healers. It never leaves the tile for a shot, so the wait ends on time and lured healers
 * don't get to spray the player.
 *
 * @example
 * ```ts
 * yield* darkBowWhileWaiting(a, () => a.time >= 48.0);
 * ```
 *
 * @category Last spawns
 */
export function* darkBowWhileWaiting(a: AttackerApi, until: () => boolean): ScriptSteps {
  const spots = new AttackSpots(a, (p, at) => !sameTile(at, p.me.position));
  const holdsDarkBow = () => a.me.weapon === "dark-bow" || a.me.count("dark-bow") > 0;
  const ready = () => a.me.destination === null && a.me.attackReadyOn <= a.tick + 1 && holdsDarkBow();
  // the ones on an attacker come to the attackers anyway, e.g. the main's own specced fighter
  const wandering = ({ target }: CombatNpcView) => target === null || a.game.player(target).role !== "attacker";
  const inReach = () =>
    a.game.combatNpcs.find((npc) => !npc.dying && wandering(npc) && spots.reachesFromHere(npc, "dark-bow"));
  const target = () => (ready() ? inReach() : undefined);
  // a wait that never ends fails the script like any other
  while (yield* a.waitUntil(() => until() || target() !== undefined)) {
    const npc = target();
    if (until()) {
      return;
    }
    if (npc === undefined) {
      continue;
    }
    const before = a.me.attackReadyOn;
    a.note("dark bowed a leftover while waiting");
    yield* fightOne(a, npc, { loadout: "dark-bow", spots, done: () => until() || a.me.attackReadyOn !== before });
  }
}
