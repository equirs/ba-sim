import type { CombatNpcView, AttackerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { combatCleared, livingCombatNpc, ownHitsKill } from "../penance/combat-npcs";
import { attackOnce, BOW_RANGE, fightOne, weaponOf, type Loadout } from "./fighting";
import { AttackSpots } from "./off-limits";
import { cleanUpBow } from "./venator";
import { luredOntoRole } from "../penance/healer-targets";

// a tile short of the longest bow range, so an npc stepping away can't pull the player off the tile
const SAFE_RANGE = 9;

/**
 * Shoots any fighter or ranger in range from the tile, walking back onto it after each shot, until none are left or
 * it's `until`, in seconds. Waits on the tile for npcs out of view. {@link cleanUpBow} chooses a bow. The tile may
 * change each tick, e.g. to keep out of a healer's way.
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
      yield* a.startWalking(spot);
    } else {
      const heading = a.me.destination !== null && sameTile(a.me.destination, spot);
      yield* sameTile(a.me.position, spot) || heading ? a.wait() : a.startWalking(spot);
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
 * Runs to the tile, and shoots any fighter or ranger in reach whenever the bow is ready.
 * Shooting will cause the attacker to stand still for a tick.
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
      yield* a.startWalking(to);
    }
  }
}

/**
 * Waits until `done` holds, and dark bows any fighter or ranger in reach that isn't targeting an attacker, e.g. while
 * the main waits to lure fresh healers. It never leaves the tile to shoot, since that may unintentionally lure healers.
 *
 * @example
 * ```ts
 * yield* darkBowWhileWaiting(a, () => a.time >= 48.0);
 * ```
 *
 * @category Last spawns
 */
export function* darkBowWhileWaiting(a: AttackerApi, done: () => boolean): ScriptSteps {
  const holdsDarkBow = () => a.me.weapon === "dark-bow" || a.me.count("dark-bow") > 0;
  // the ones on an attacker come to the attackers anyway, e.g. the main's own specced fighter
  const wandering = (npc: CombatNpcView) => !luredOntoRole(a, npc, "attacker");
  const bow = (npc: CombatNpcView) => (holdsDarkBow() && wandering(npc) ? "dark-bow" : null);
  yield* shootFromHere(a, done, bow, "dark bowed a leftover while waiting");
}

/**
 * Waits until `done` holds, and shoots any fighter or ranger in reach until it dies, e.g. before one hits the main,
 * thus preventing the cape emote due to combat cooldown. Like {@link darkBowWhileWaiting}, it never leaves the tile to
 * shoot.
 *
 * @category Leftover penance
 */
export function* cleanUpWhileWaiting(a: AttackerApi, done: () => boolean): ScriptSteps {
  const bow = (npc: CombatNpcView) => (ownHitsKill(a, npc) ? null : cleanUpBow(a, npc));
  yield* shootFromHere(a, done, bow, "shot a leftover while waiting");
}

// waits on the tile until `done` holds, shooting any npc in reach that `bow` picks a bow for
function* shootFromHere(
  a: AttackerApi,
  done: () => boolean,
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
  while (yield* a.waitUntil(() => done() || target() !== undefined)) {
    const npc = target();
    if (done()) {
      return;
    }
    if (npc === undefined) {
      continue;
    }
    const before = a.me.attackReadyOn;
    const from = a.me.position;
    a.note(note);
    yield* fightOne(a, npc, { loadout: bow(npc)!, spots, done: () => done() || a.me.attackReadyOn !== before });
    // the attack goes on after the shot, and would walk the player after an npc that leaves the range
    if (!done()) {
      yield* a.startWalking(from);
    }
  }
}
