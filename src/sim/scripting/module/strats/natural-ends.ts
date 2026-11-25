import type { HealerApi, HealerView, PlayerApi, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile } from "../core/tile";
import { feedUpTo } from "./healers";
import { deathTick, regenOn, type PoisonTracker } from "./poison";
import { catchFor, landing, type Catch } from "./lure-catching";
import { stepOffRunnerPaths } from "./moving";
import { restockCalledFood } from "./restocking";
import { HEALER_DISPENSER } from "../tiles";

const POISON_INTERVAL = 5;
const MOST_FOODS = 12;
// a healer this close to the spam tile is met there
const NEAR_SPAM = 8;
// how far from the healer player the spam feeds before the rest
const SPAM_REACH = 6;
// the food a late restock takes after the call holding the spam changes
const LATE_RESTOCK = 15;

/**
 * Returns the first tick at or after `tick` on the goal's poison clock, which ticks every 3.0s (e.g. 78.0 or 81.0 after a
 * 75.0 goal). Healers poisoned on time all die on it.
 */
export function naturalEndFrom(goal: number, tick: number): number {
  return tick <= goal ? goal : goal + Math.ceil((tick - goal) / POISON_INTERVAL) * POISON_INTERVAL;
}

/** A healer player's last spam: the healers it feeds and where, and the end it aims for, which a script may push back. */
export interface Spam {
  readonly tracker: PoisonTracker;
  /** The tick the healers should die by, on the poison clock of the best end. */
  goal: number;
  /** A healer dying before this tick would bring out another reserve, so a food that would do so waits. */
  readonly lastCheck: number;
  /** Where teammates bring the healers to spam. */
  readonly at: Tile;
  /** Returns the healer's place in the feeding order, lowest first, within reach of the player. */
  readonly group: (healer: HealerView) => number;
  /** Returns whether a teammate holds the healer away from the spam tile, e.g. one that called it at the cannon. */
  readonly heldAway?: (healer: HealerView) => boolean;
  /**
   * The tiles the player waits and feeds from instead of the spam tile, each beside lure tiles, e.g. (46,23) and (47,24)
   * by the horn of glory platform. A healer on its way to a lure tile gets no food until it lands (user).
   */
  readonly catches?: readonly Catch[];
}

// the healer's death on its counted poison after the foods, one a tick from the tick after `from` (now by default)
function deathAfter(p: PlayerApi, spam: Spam, healer: HealerView, { foods, from = p.game.tick }: Feeding): number {
  spam.tracker.update(p.game.tick, p.game.healers);
  const fedOn = Array.from({ length: foods }, (_, i) => from + 1 + i);
  return deathTick(spam.tracker.estimate(healer), p.game.tick, (tick) => regenOn(healer, tick), fedOn);
}

interface Feeding {
  readonly foods: number;
  readonly from?: number;
}

// whether the healer outlives the goal, with a zombie left alone since food would start its poison over
function needsFood(p: PlayerApi, spam: Spam, healer: HealerView): boolean {
  return !healer.dying && !healer.zombie && deathAfter(p, spam, healer, { foods: 0 }) > spam.goal;
}

function needing(p: PlayerApi, spam: Spam): HealerView[] {
  return p.game.healers.filter(
    (healer) => needsFood(p, spam, healer) && deathAfter(p, spam, healer, { foods: 1 }) > spam.lastCheck,
  );
}

// the fewest foods, one a tick from the tick after `from`, that kill the healer at its soonest natural end, and that end
function soonestEnd(p: PlayerApi, spam: Spam, healer: HealerView, from: number): { foods: number; end: number } {
  let best = { foods: 0, end: Infinity };
  for (let foods = 0; foods <= MOST_FOODS; foods++) {
    const end = naturalEndFrom(spam.goal, deathAfter(p, spam, healer, { foods, from }));
    if (end < best.end) {
      best = { foods, end };
    }
  }
  return best;
}

// where the player meets the healer: on the spam tile, unless it's held away or wanders far from it and the player
function meetingTile(p: PlayerApi, spam: Spam, healer: HealerView): Tile {
  const away =
    (spam.heldAway?.(healer) ?? false) ||
    (healer.target === null &&
      chebyshev(healer.position, spam.at) > NEAR_SPAM &&
      chebyshev(healer.position, p.me.position) > NEAR_SPAM);
  return away ? healer.position : spam.at;
}

/**
 * Returns the natural end of the spam if it starts on the tick: the player feeds the healers that need food on the spam
 * tile, then those held away, one food a tick and 2 tiles a tick between them. Each gets the fewest foods that kill it
 * at its soonest natural end, from its counted poison.
 */
export function spamEnd(p: PlayerApi, spam: Spam, from: number): number {
  const order = needing(p, spam)
    .map((healer) => ({ healer, at: meetingTile(p, spam, healer) }))
    .sort((a, b) => chebyshev(a.at, spam.at) - chebyshev(b.at, spam.at) || spam.group(a.healer) - spam.group(b.healer));
  let tick = from;
  let at = spam.at;
  let end = spam.goal;
  for (const { healer, at: meet } of order) {
    tick += Math.ceil(chebyshev(at, meet) / 2);
    at = meet;
    const soonest = soonestEnd(p, spam, healer, tick);
    tick += soonest.foods;
    end = Math.max(end, soonest.end);
  }
  return end;
}

// whether the healer follows the player, as rps do from the dispenser
function followsMe(p: PlayerApi, { target }: HealerView): boolean {
  return target?.kind === "player" && sameTile(target.position, p.me.position);
}

/**
 * The rp a healer player spams in a row: a follower that reached the player, which then sprays and may wander off
 * (user).
 */
interface Rp {
  readonly id: number;
  readonly at: Tile;
}

// how far from where the rp reached the player it gets followed, so the other lured rps still get fed (user)
const RP_LEASH = 4;

// the healer to feed next, or null to go to the spam tile first: an rp that reached the player, then those on the spam
// tile, and those held away or elsewhere once they're fed (user)
function spamTarget(p: PlayerApi, spam: Spam, left: readonly HealerView[], rp: Rp | null): HealerView | null {
  const distance = (healer: HealerView) => chebyshev(healer.position, p.me.position);
  const spammed = left.find(({ id }) => id === rp?.id);
  if (spammed !== undefined) {
    return spammed;
  }
  // a follower comes along to the spam tile and gets no food until it reaches the player (user)
  const coming = (healer: HealerView) => followsMe(p, healer) && distance(healer) > 1;
  const awayWithMe = (healer: HealerView) => coming(healer) && chebyshev(healer.position, spam.at) > SPAM_REACH;
  if (left.some(awayWithMe) && !onWaitTile(p, spam)) {
    return null;
  }
  // walking into a healer on its way down to a lure tile body blocks it, which wastes the player's steps (user)
  const comingDown = (healer: HealerView) => landing(p, healer, spam.catches ?? []);
  const nearSpam = (healer: HealerView) =>
    chebyshev(healer.position, spam.at) <= SPAM_REACH && !(spam.heldAway?.(healer) ?? false);
  const feedable = left.filter((healer) => !coming(healer) && !comingDown(healer));
  const near = feedable.filter(nearSpam);
  // the player waits for one coming down rather than leave for a healer elsewhere
  if (near.length === 0 && left.some(comingDown)) {
    return null;
  }
  const candidates = near.length > 0 ? near : feedable;
  const inReach = candidates.filter((healer) => distance(healer) <= SPAM_REACH);
  if (inReach.length === 0 && chebyshev(p.me.position, spam.at) > SPAM_REACH) {
    return null;
  }
  const byGroup = (a: HealerView, b: HealerView) => spam.group(a) - spam.group(b) || distance(a) - distance(b);
  return [...(inReach.length > 0 ? inReach : candidates)].sort(byGroup)[0] ?? null;
}

// where the player waits for healers: the catch beside the most of their lure tiles, else the spam tile
function waitTile(p: PlayerApi, spam: Spam, left: readonly HealerView[]): Tile {
  return spam.catches === undefined ? spam.at : catchFor(p, spam.catches, left);
}

function onWaitTile(p: PlayerApi, spam: Spam): boolean {
  const tiles = spam.catches?.map(({ at }) => at) ?? [spam.at];
  return tiles.some((at) => sameTile(at, p.me.position));
}

// a follower that stopped following within this many tiles of the player sprayed it, a run's tick ago at most
const SPRAYED_WITHIN = 3;

// the follower that reached the player since the last check, if any: one beside the player, or one that sprayed it
function reachedRp(p: PlayerApi, left: readonly HealerView[], followers: ReadonlySet<number>): Rp | null {
  const reached = left.find(
    (healer) =>
      followers.has(healer.id) && !followsMe(p, healer) && chebyshev(healer.position, p.me.position) <= SPRAYED_WITHIN,
  );
  const beside = left.find((healer) => followsMe(p, healer) && chebyshev(healer.position, p.me.position) <= 1);
  const rp = reached ?? beside;
  return rp === undefined ? null : { id: rp.id, at: p.me.position };
}

// how close to the player's way a healer gets an rp on the way
const ON_THE_WAY = 3;

/**
 * Walks to the tile around runners, feeding a food at a time to the healers within 3 tiles that would outlive the goal,
 * e.g. those lured to the cannon on the way to the dispenser (user). It returns on the tile or at the time, so the next click (e.g. a
 * take) can queue during the rest of the walk. `only` limits which healers, e.g. to leave lured ones alone.
 */
export function* rpOnTheWay(
  h: HealerApi,
  spam: Spam,
  { to, until, only = () => true }: { to: Tile; until: number; only?: (healer: HealerView) => boolean },
): ScriptSteps {
  // an object's tile, e.g. the dispenser, is reached beside it
  while ((chebyshev(h.me.position, to) > 1 || h.me.destination !== null) && h.time < until) {
    const [near] = needing(h, spam).filter(
      (healer) => only(healer) && !healer.stunned && chebyshev(healer.position, h.me.position) <= ON_THE_WAY,
    );
    if (near === undefined) {
      // the run passes runners on their way to the trap, and a bumped one loses its timing (e.g. on x=45)
      yield* stepOffRunnerPaths(h, to, { plan: true });
    } else {
      const tick = h.game.tick;
      yield* feedUpTo(h, near.id, 1, until);
      // a feed that can't start returns at once
      if (h.game.tick === tick) {
        yield* h.wait();
      }
    }
  }
}

/**
 * Feeds the healers that would outlive the goal a food at a time, those in reach first by their group, then nearest,
 * and those held away last. An rp following the player gets no food until it reaches the player, then gets spammed in
 * a row. With none in reach, it waits on the spam tile or a catch, and goes from there after the nearest. Out of the call's food, e.g.
 * after the call holding the spam changes, it restocks that call.
 */
export function* spamToTheEnd(h: HealerApi, spam: Spam): ScriptSteps {
  let rp: Rp | null = null;
  let followers = new Set<number>();
  for (;;) {
    const call = yield* h.hearCall();
    const left = needing(h, spam);
    if (left.length > 0 && h.me.count(call) === 0) {
      h.note("restocked late");
      yield* h.walkTo(HEALER_DISPENSER);
      yield* restockCalledFood(h, LATE_RESTOCK);
      continue;
    }
    if (left.length === 0) {
      if (h.game.healersKilled >= h.game.healersTotal) {
        return;
      }
      yield* h.wait();
      continue;
    }
    const leashed = (at: Rp) => left.some(({ id, position }) => id === at.id && chebyshev(position, at.at) <= RP_LEASH);
    if (rp === null || !leashed(rp)) {
      rp = reachedRp(h, left, followers);
    }
    followers = new Set(left.filter((healer) => followsMe(h, healer)).map(({ id }) => id));
    const target = spamTarget(h, spam, left, rp);
    if (target === null) {
      const at = waitTile(h, spam, left);
      yield* sameTile(h.me.destination ?? h.me.position, at) ? h.wait() : h.send(h.clicks.walk(at));
      continue;
    }
    yield* feedUpTo(h, target.id, 1);
  }
}
