import type { CombatNpcView, AttackerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { combatCleared, livingCombatNpc, ownHitsKill } from "../penance/combat-npcs";
import { attackOnce, BOW_RANGE, fightOne, weaponOf, type Loadout } from "./fighting";
import { AttackSpots } from "./off-limits";
import { cleanUpBow } from "./venator";

// a tile short of the bows' 10, so an npc stepping away can't pull the player off the tile
const SAFE_RANGE = 9;

/**
 * Shoots any fighter or ranger in range from the tile, walking back onto it after each shot, until none is left or the
 * time comes. It waits on the tile for ones out of view. {@link cleanUpBow} picks the bow. The tile may change each tick, e.g. to keep out of a healer's way.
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
    if (target !== undefined && sameTile(a.me.position, spot)) {
      yield* attackOnce(a, target, { loadout: cleanUpBow(a, target) });
      yield* a.send(a.clicks.walk(spot));
    } else {
      const heading = a.me.destination !== null && sameTile(a.me.destination, spot);
      yield* sameTile(a.me.position, spot) || heading ? a.wait() : a.send(a.clicks.walk(spot));
    }
  }
}

/**
 * How {@link cleanUpAlong} runs.
 *
 * @category Whole fights
 */
export interface CleanUpRun {
  /** Picks the bow, {@link cleanUpBow} by default. */
  readonly loadout?: (npc: CombatNpcView) => Loadout;
  /** Ends the run early, e.g. to click on from a corner before the player stops there. */
  readonly past?: () => boolean;
}

/**
 * Runs to the tile, and shoots any fighter or ranger in reach whenever the bow is ready. A shot stops the run for a
 * tick.
 *
 * @example
 * ```ts
 * yield* cleanUpAlong(a, tile(36, 31));
 * ```
 *
 * @category Whole fights
 */
export function* cleanUpAlong(a: AttackerApi, to: Tile, { loadout, past }: CleanUpRun = {}): ScriptSteps {
  const inReach = (npc: CombatNpcView) =>
    !npc.dying &&
    !ownHitsKill(a, npc) &&
    chebyshev(a.me.position, npc.position) <= BOW_RANGE &&
    a.game.lineOfSight(a.me.position, npc.position);
  const lost = ({ kind, id }: CombatNpcView) => {
    const now = livingCombatNpc(a, kind, id);
    return now === undefined || !inReach(now);
  };
  while (!sameTile(a.me.position, to) && past?.() !== true) {
    const readyOn = a.me.attackReadyOn;
    const npc = readyOn <= a.tick + 1 ? a.game.combatNpcs.find(inReach) : undefined;
    if (npc !== undefined) {
      const done = () => a.me.attackReadyOn !== readyOn || lost(npc);
      yield* fightOne(a, npc, { loadout: loadout?.(npc) ?? cleanUpBow(a, npc), done });
    } else if (a.me.destination !== null && sameTile(a.me.destination, to)) {
      yield* a.wait();
    } else {
      yield* a.send(a.clicks.walk(to));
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
  const holdsDarkBow = () => a.me.weapon === "dark-bow" || a.me.count("dark-bow") > 0;
  // the ones on an attacker come to the attackers anyway, e.g. the main's own specced fighter
  const wandering = ({ target }: CombatNpcView) => target === null || a.game.player(target).role !== "attacker";
  const bow = (npc: CombatNpcView) => (holdsDarkBow() && wandering(npc) ? "dark-bow" : null);
  yield* shootFromHere(a, until, bow, "dark bowed a leftover while waiting");
}

/**
 * Waits until `until` holds, and shoots any fighter or ranger in reach until it dies, e.g. before one hits the main and
 * the hit blocks its cape. Like {@link darkBowWhileWaiting}, it never leaves the tile for a shot.
 *
 * @category Leftover penance
 */
export function* cleanUpWhileWaiting(a: AttackerApi, until: () => boolean): ScriptSteps {
  const bow = (npc: CombatNpcView) => (ownHitsKill(a, npc) ? null : cleanUpBow(a, npc));
  yield* shootFromHere(a, until, bow, "shot a leftover while waiting");
}

// waits on the tile until `until` holds, shooting any npc in reach that `bow` picks a bow for
function* shootFromHere(
  a: AttackerApi,
  until: () => boolean,
  bow: (npc: CombatNpcView) => Loadout | null,
  note: string,
): ScriptSteps {
  const spots = new AttackSpots(a, (p, at) => !sameTile(at, p.me.position));
  const ready = () => a.me.destination === null && a.me.attackReadyOn <= a.tick + 1;
  const reaches = (npc: CombatNpcView) => {
    const loadout = npc.dying ? null : bow(npc);
    return loadout !== null && spots.reachesFromHere(npc, weaponOf(a, loadout));
  };
  const target = () => (ready() ? a.game.combatNpcs.find(reaches) : undefined);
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
    const from = a.me.position;
    a.note(note);
    yield* fightOne(a, npc, { loadout: bow(npc)!, spots, done: () => until() || a.me.attackReadyOn !== before });
    // the attack goes on after the shot, and would walk the player after an npc that leaves the range
    if (!until()) {
      yield* a.send(a.clicks.walk(from));
    }
  }
}
