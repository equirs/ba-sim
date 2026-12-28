import type { HealerApi, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { hearOrGuessPoison } from "../calls/unheard-calls";
import { chebyshev, sameTile } from "../../core/tile";
import { destroyOtherFood, feedAroundRunners, feedUpTo } from "./healers";
import { SPAM_GUARD, UnheldTargets } from "../movement/unheld-targets";
import { SpamHeading } from "./spam-heading";
import { deathTick, regenOn, type PoisonTracker } from "../penance/poison";
import { hasWanderer, killWanderers } from "./late-healers";
import { catchFor, landing, type Catch } from "./lure-catching";
import { letLand } from "../movement/landing";
import { EAST_TRAP, HEALER_DISPENSER } from "../../tiles";
import { TICK } from "../../core/time";
import { followsMe, isWandering } from "../penance/healer-targets";
import { POISON_INTERVAL_TICKS } from "../../mechanics";
import { likelyTarget } from "../penance/target-guesses";

const MOST_FOODS = 12;
// how close to the spam tile a healer must be to meet it there
const NEAR_SPAM = 8;
// how far from the healer player the spam feeds healers before the rest
const SPAM_REACH = 6;

/**
 * Returns the first tick at or after `tick` on the goal's poison clock, which hits every 3.0s, e.g. 78.0 or 81.0 after
 * a 75.0 goal. Healers poisoned on time all die on it.
 */
export function naturalEndFrom(goal: number, tick: number): number {
  return tick <= goal ? goal : goal + Math.ceil((tick - goal) / POISON_INTERVAL_TICKS) * POISON_INTERVAL_TICKS;
}

/**
 * How a healer player spams the last healers: which ones, where, and the end to aim for, which a script may push back.
 *
 * @category Last foods
 */
export interface Spam {
  readonly tracker: PoisonTracker;
  /** The tick the healers should die by, on the poison clock of the best end. */
  goalTick: number;
  /**
   * The best end, e.g. 75.0. Past the goal, healers still get fed if more foods would bring their natural end forward,
   * since a later called end is only a guess.
   */
  readonly best?: number;
  /** A healer that dies before this tick brings out another reserve, so any food that would cause that waits. */
  readonly lastCheckTick: number;
  /** Where teammates bring the healers to spam. */
  readonly at: Tile;
  /** Returns the healer's place in the feeding order among healers in reach, lowest first. */
  readonly group: (healer: HealerView) => number;
  /** Returns whether a teammate holds the healer away from the spam tile, e.g. one that called it at the cannon. */
  readonly heldAway?: (healer: HealerView) => boolean;
  /**
   * The tiles the player waits and feeds from instead of the spam tile, each beside lure tiles, e.g. (46,23) and
   * (47,24) by the horn of glory platform. A healer on its way to a lure tile isn't fed until it gets there.
   */
  readonly catches?: readonly Catch[];
  /** The most foods in a row to consider for one healer, 12 by default. A fresh healer can need more, e.g. W9's 8th. */
  readonly mostFoods?: number;
  /**
   * Returns the damage the healer takes on the tick besides poison, e.g. from reds fired during a stall. None by
   * default.
   */
  readonly eggDamage?: (healer: HealerView, tick: number) => number;
  /** Whether to stay out of runners' way while feeding, e.g. for a spam beside their path to the trap. */
  readonly aroundRunners?: true;
  /**
   * Whether healers that the player can feed without a step go before any group. This saves walking between healers,
   * e.g. ones spread over the horn of glory platform's lure tiles.
   */
  readonly stayPut?: true;
}

// the healer's death on its counted poison after the foods, one a tick from the tick after `from` (now by default)
function deathAfter(p: PlayerApi, spam: Spam, healer: HealerView, { foods, from = p.game.tick }: Feeding): number {
  spam.tracker.update(p.game.tick, p.game.healers);
  const fedOn = Array.from({ length: foods }, (_, i) => from + 1 + i);
  const damage = (tick: number) => regenOn(healer, tick) + (spam.eggDamage?.(healer, tick) ?? 0);
  return deathTick(spam.tracker.estimate(healer), p.game.tick, damage, fedOn);
}

interface Feeding {
  readonly foods: number;
  readonly from?: number;
}

// whether the healer outlives the goal, leaving zombies alone since food would restart their poison
function needsFood(p: PlayerApi, spam: Spam, healer: HealerView): boolean {
  return !healer.dying && !healer.zombie && deathAfter(p, spam, healer, { foods: 0 }) > spam.goalTick;
}

// whether more foods would bring the healer's natural end on the best end's clock forward, beyond what the goal needs
function soonerEnd(p: PlayerApi, spam: Spam, healer: HealerView): boolean {
  if (spam.best === undefined || healer.dying || healer.zombie) {
    return false;
  }
  const now = naturalEndFrom(spam.best, deathAfter(p, spam, healer, { foods: 0 }));
  for (let foods = 1; foods <= (spam.mostFoods ?? MOST_FOODS); foods++) {
    if (naturalEndFrom(spam.best, deathAfter(p, spam, healer, { foods })) < now) {
      return true;
    }
  }
  return false;
}

/** Returns the healers that need food for the goal, except ones that another food would kill by the last check. */
export function needing(p: PlayerApi, spam: Spam, wants = needsFood): HealerView[] {
  return p.game.healers.filter(
    (healer) => wants(p, spam, healer) && deathAfter(p, spam, healer, { foods: 1 }) > spam.lastCheckTick,
  );
}

// the healers that outlive the goal, or if none do, the ones that more foods would kill at an earlier natural end
function spamLeft(p: PlayerApi, spam: Spam): HealerView[] {
  const left = needing(p, spam);
  return left.length > 0 ? left : needing(p, spam, soonerEnd);
}

// the fewest foods, one a tick from the tick after `from`, that kill the healer at its earliest natural end, and that
// end
function soonestEnd(p: PlayerApi, spam: Spam, healer: HealerView, from: number): { foods: number; end: number } {
  let best = { foods: 0, end: Infinity };
  for (let foods = 0; foods <= (spam.mostFoods ?? MOST_FOODS); foods++) {
    const end = naturalEndFrom(spam.goalTick, deathAfter(p, spam, healer, { foods, from }));
    if (end < best.end) {
      best = { foods, end };
    }
  }
  return best;
}

/** Returns how many more foods, one a tick, the healers in view need to all die by the tick. */
export function foodsToEndBy(p: PlayerApi, spam: Spam, end: number): number {
  const most = spam.mostFoods ?? MOST_FOODS;
  const foodsFor = (healer: HealerView) => {
    let foods = 0;
    while (foods < most && deathAfter(p, spam, healer, { foods }) > end) {
      foods++;
    }
    return foods;
  };
  return p.game.healers.reduce((sum, healer) => sum + (healer.dying || healer.zombie ? 0 : foodsFor(healer)), 0);
}

// Where the player meets the healer: on the spam tile, unless it's held away or roaming far from it. Teammates by the
// trap relure a roaming healer near the player there, but one elsewhere stays put.
function meetingTile(p: PlayerApi, spam: Spam, healer: HealerView): Tile {
  const near = (at: Tile) => chebyshev(healer.position, at) <= NEAR_SPAM;
  const roams = likelyTarget(p, healer) === null && !near(spam.at) && !(near(p.me.position) && near(EAST_TRAP));
  return (spam.heldAway?.(healer) ?? false) || roams ? healer.position : spam.at;
}

/**
 * Returns whether the wave won't end on time, checked as the player reaches the dispenser. That's when two or more of
 * the healers with the ids follow the player, or one is wandering far from the spam tile. These b1 waves almost never
 * end by 75.0.
 */
export function endsLate(p: PlayerApi, ids: readonly number[], spamAt: Tile): boolean {
  const watched = p.game.healers.filter(({ id, dying, zombie }) => ids.includes(id) && !dying && !zombie);
  const followers = watched.filter((healer) => followsMe(p, healer)).length;
  const farWanderer = watched.some(
    (healer) => isWandering(p, healer) && chebyshev(healer.position, spamAt) > NEAR_SPAM,
  );
  return followers >= 2 || farWanderer;
}

/**
 * Returns the spam moved to the nearest wandering healer if every healer left is either wandering or following the
 * player, since none are waiting on the spam tile.
 */
function spamWhere(p: PlayerApi, spam: Spam, left: readonly HealerView[]): Spam {
  const far = (healer: HealerView) => isWandering(p, healer) && chebyshev(healer.position, spam.at) > NEAR_SPAM;
  const wanderers = left.filter(far);
  if (wanderers.length === 0 || !left.every((healer) => followsMe(p, healer) || far(healer))) {
    return spam;
  }
  const distance = (healer: HealerView) => chebyshev(healer.position, p.me.position);
  const [nearest] = [...wanderers].sort((a, b) => distance(a) - distance(b));
  return { ...spam, at: nearest!.position, catches: [] };
}

/**
 * Returns the natural end of the spam if it starts on the tick. The player feeds the healers on the spam tile, then the
 * ones held away, one food a tick. They cover 2 tiles a tick between healers, or 1 to catch a wandering one. Each
 * healer gets the fewest foods that kill it at its earliest natural end, based on its counted poison. A spam that
 * starts elsewhere, e.g. at the dispenser with a follower, feeds the healers nearest to the start first.
 */
export function spamEnd(p: PlayerApi, given: Spam, from: number, start?: Tile): number {
  const spam = spamWhere(p, given, needing(p, given));
  const first = start ?? spam.at;
  const order = needing(p, spam)
    .map((healer) => ({ healer, at: meetingTile(p, spam, healer) }))
    .sort((a, b) => chebyshev(a.at, first) - chebyshev(b.at, first) || spam.group(a.healer) - spam.group(b.healer));
  let tick = from;
  let at = first;
  let end = spam.goalTick;
  for (const { healer, at: meet } of order) {
    // the player runs 2 tiles a tick, and a wandering healer may walk 1 tile a tick away from them
    tick += Math.ceil(chebyshev(at, meet) / (isWandering(p, healer) ? 1 : 2));
    at = meet;
    const soonest = soonestEnd(p, spam, healer, tick);
    tick += soonest.foods;
    end = Math.max(end, soonest.end);
  }
  return end;
}

/** An rp the healer player spams in a row: a follower that reached the player, then sprays and may wander off. */
interface Rp {
  readonly id: number;
  readonly at: Tile;
}

// how far to follow the rp from where it reached the player, so the other lured rps still get fed
const RP_LEASH = 4;

// The healer to feed next, or null to go to the spam tile first. An rp that reached the player goes first, then healers
// on the spam tile, then ones held away or elsewhere.
function spamTarget(p: PlayerApi, spam: Spam, left: readonly HealerView[], rps: readonly Rp[]): HealerView | null {
  const distance = (healer: HealerView) => chebyshev(healer.position, p.me.position);
  // an rp that sprayed and starts to roam goes first, before it's out of reach
  const queued = left.filter(({ id }) => rps.some((rp) => rp.id === id));
  const leaving = queued.find((healer) => chebyshev(healer.nextPosition, p.me.position) > distance(healer));
  const spammed = leaving ?? queued.find(({ id }) => id === rps[0]?.id);
  if (spammed !== undefined) {
    return spammed;
  }
  // A follower comes along to the spam tile and isn't fed until it reaches the player. One that's stuck behind a wall,
  // e.g. west of W9's crevice, never does.
  const stuck = (healer: HealerView) => sameTile(healer.nextPosition, healer.position);
  const coming = (healer: HealerView) => followsMe(p, healer) && distance(healer) > 1 && !stuck(healer);
  const awayWithMe = (healer: HealerView) => coming(healer) && chebyshev(healer.position, spam.at) > SPAM_REACH;
  if (left.some(awayWithMe) && !onWaitTile(p, spam)) {
    return null;
  }
  // walking into a healer on its way to a lure tile blocks it, which wastes the player's steps
  const comingDown = (healer: HealerView) => landing(p, healer, spam.catches ?? []);
  const nearSpam = (healer: HealerView) =>
    chebyshev(healer.position, spam.at) <= SPAM_REACH && !(spam.heldAway?.(healer) ?? false);
  const feedable = left.filter((healer) => !coming(healer) && !comingDown(healer));
  const near = feedable.filter(nearSpam);
  // wait for one on its way to a lure tile rather than leave for a healer elsewhere
  if (near.length === 0 && left.some(comingDown)) {
    return null;
  }
  const candidates = near.length > 0 ? near : feedable;
  const inReach = candidates.filter((healer) => distance(healer) <= SPAM_REACH);
  if (inReach.length === 0 && chebyshev(p.me.position, spam.at) > SPAM_REACH) {
    return null;
  }
  return firstByGroup(p, spam, inReach.length > 0 ? inReach : candidates);
}

// the first healer by group, then by distance; with `stayPut`, one beside the player goes first
function firstByGroup(p: PlayerApi, spam: Spam, healers: readonly HealerView[]): HealerView | null {
  const distance = (healer: HealerView) => chebyshev(healer.position, p.me.position);
  const byGroup = (a: HealerView, b: HealerView) => spam.group(a) - spam.group(b) || distance(a) - distance(b);
  const beside = healers.filter((healer) => besideMe(p, healer));
  return [...(spam.stayPut && beside.length > 0 ? beside : healers)].sort(byGroup)[0] ?? null;
}

/**
 * Returns whether the healer is standing still directly north, south, east or west of the player, where a feed doesn't
 * need a step.
 *
 * @category Feeding
 */
export function besideMe(p: PlayerApi, { position, nextPosition }: HealerView): boolean {
  const { x, y } = p.me.position;
  return sameTile(position, nextPosition) && Math.abs(position.x - x) + Math.abs(position.y - y) === 1;
}

// where the player waits for healers: the catch beside the most of their lure tiles, else the spam tile
function waitTile(p: PlayerApi, spam: Spam, left: readonly HealerView[]): Tile {
  return spam.catches === undefined || spam.catches.length === 0 ? spam.at : catchFor(p, spam.catches, left);
}

function onWaitTile(p: PlayerApi, spam: Spam): boolean {
  const tiles = spam.catches?.length ? spam.catches.map(({ at }) => at) : [spam.at];
  return tiles.some((at) => sameTile(at, p.me.position));
}

// a follower that stopped following within this many tiles of the player sprayed them, at most a run's tick ago
const SPRAYED_WITHIN = 3;

// the followers that reached the player since the last check: ones beside them, and ones that sprayed them
function reachedRps(p: PlayerApi, left: readonly HealerView[], followers: ReadonlySet<number>): Rp[] {
  const near = (healer: HealerView, within: number) => chebyshev(healer.position, p.me.position) <= within;
  const sprayed = (healer: HealerView) =>
    followers.has(healer.id) && !followsMe(p, healer) && near(healer, SPRAYED_WITHIN);
  const beside = (healer: HealerView) => followsMe(p, healer) && near(healer, 1);
  return left.filter((healer) => sprayed(healer) || beside(healer)).map(({ id }) => ({ id, at: p.me.position }));
}

// keeps the called food and stocks up the free slots in one click, which gives some of each food in case the call
// changes again
function* restockMix(h: HealerApi): ScriptSteps {
  yield* destroyOtherFood(h);
  yield* h.stockPoison();
}

/**
 * Feeds the healers that would outlive the goal, one food at a time. The ones in reach go first, by group and then
 * distance, and the ones held away go last. An rp following the player isn't fed until it reaches them, then gets
 * spammed in a row. With none in reach, the player waits on the spam tile or a catch, then goes after the nearest from
 * there. Once no healer in view needs food, they go after one out of view that outlives the goal. If they run out of
 * the called food, e.g. after the call changes, they restock a mix.
 *
 * @category Last foods
 */
export function* spamToTheEnd(h: HealerApi, spam: Spam): ScriptSteps {
  // the followers that reached the player, spammed in turn
  let rps: Rp[] = [];
  let followers = new Set<number>();
  const unheld = new UnheldTargets();
  const heading = new SpamHeading(h);
  for (;;) {
    yield* letLand(h);
    const call = yield* hearOrGuessPoison(h);
    const left = spamLeft(h, spam);
    if (left.length > 0 && h.me.count(call) === 0) {
      h.note("restocked late");
      yield* h.walkTo(HEALER_DISPENSER);
      yield* restockMix(h);
      continue;
    }
    if (left.length === 0) {
      if (yield* finishSpam(h, spam)) {
        return;
      }
      continue;
    }
    const leashed = (at: Rp) => left.some(({ id, position }) => id === at.id && chebyshev(position, at.at) <= RP_LEASH);
    const reached = reachedRps(h, left, followers).filter(({ id }) => !rps.some((rp) => rp.id === id));
    rps = [...rps, ...reached].filter(leashed);
    followers = new Set(left.filter((healer) => followsMe(h, healer)).map(({ id }) => id));
    const here = spamWhere(h, spam, left);
    const pick = (options: readonly HealerView[]) => heading.kept(options) ?? spamTarget(h, here, options, rps);
    const target = spam.aroundRunners ? unheld.next(h, call, left, pick) : pick(left);
    heading.setOut(target);
    if (target === null) {
      const at = waitTile(h, here, left);
      yield* sameTile(h.me.destination ?? h.me.position, at) ? h.wait() : h.startWalking(at);
      continue;
    }
    const tick = h.game.tick;
    // around runners, pick the target again each tick, since a runner's path can hold up its feed for a while
    const aroundRunners = () => feedAroundRunners(h, target.id, 1, { ...SPAM_GUARD, deadline: h.time + TICK });
    yield* spam.aroundRunners ? aroundRunners() : feedUpTo(h, target.id, 1);
    // a feed that can't start returns at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// If no healer in view needs food, goes after one that wandered off, or waits a tick. Returns whether every healer is
// dead.
function* finishSpam(h: HealerApi, spam: Spam): ScriptSteps<boolean> {
  if (h.game.healersKilled >= h.game.healersTotal) {
    return true;
  }
  // from farther away, e.g. at the dispenser, the healers by the spam tile are out of view too
  if (chebyshev(h.me.position, spam.at) <= SPAM_REACH && hasWanderer(h, spam)) {
    h.note("went after a healer out of view");
    yield* killWanderers(h, spam);
    return true;
  }
  yield* waitForHealers(h, spam);
  return false;
}

// Waits on the spam tile for healers to need food. Healers out of view, e.g. after a late restock, are still near it.
function* waitForHealers(h: HealerApi, spam: Spam): ScriptSteps {
  const away = chebyshev(h.me.position, spam.at) > SPAM_REACH;
  const heading = sameTile(h.me.destination ?? h.me.position, spam.at);
  yield* away && !heading ? h.startWalking(spam.at) : h.wait();
}
