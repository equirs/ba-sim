import type { HealerApi, HealerView, PlayerApi, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { destroyOtherFood, feedAroundRunners, feedUpTo } from "./healers";
import { SPAM_GUARD, UnheldTargets } from "../moving/unheld-targets";
import { SpamHeading } from "./spam-heading";
import { deathTick, regenOn, type PoisonTracker } from "../penance/poison";
import { catchFor, landing, type Catch } from "./lure-catching";
import { stepOffRunnerPaths } from "../moving/moving";
import { restockStep } from "./restocking";
import { EAST_TRAP, HEALER_DISPENSER } from "../../tiles";
import { TICK } from "../../core/time";
import { followsMe } from "../penance/healer-targets";

const POISON_INTERVAL = 5;
const MOST_FOODS = 12;
// a healer this close to the spam tile is met there
const NEAR_SPAM = 8;
// how far from the healer player the spam feeds before the rest
const SPAM_REACH = 6;
const HALF_TICK = 0.3;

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
  /**
   * The best end, e.g. 75.0. A healer whose natural end on its clock more foods can still bring forward keeps getting
   * them past the goal, as a later called end is only a guess (user).
   */
  readonly best?: number;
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
  /** The most foods in a row the estimate gives a healer, 12 by default. A fresh healer can need more (e.g. W9's 8th). */
  readonly mostFoods?: number;
  /** Damage the healer takes on the tick besides poison, e.g. from reds fired during a stall. None by default. */
  readonly eggDamage?: (healer: HealerView, tick: number) => number;
  /** Whether the feeds keep out of runners' way, e.g. for a spam beside the runners' way to the trap. */
  readonly aroundRunners?: true;
  /**
   * Whether a healer the player feeds without a step goes before any group, so the player walks between healers less,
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

// whether the healer outlives the goal, with a zombie left alone since food would start its poison over
function needsFood(p: PlayerApi, spam: Spam, healer: HealerView): boolean {
  return !healer.dying && !healer.zombie && deathAfter(p, spam, healer, { foods: 0 }) > spam.goal;
}

// whether more foods bring the healer's natural end on the best end's clock forward, past what the goal needs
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

function needing(p: PlayerApi, spam: Spam, wants = needsFood): HealerView[] {
  return p.game.healers.filter(
    (healer) => wants(p, spam, healer) && deathAfter(p, spam, healer, { foods: 1 }) > spam.lastCheck,
  );
}

// the healers that outlive the goal, or once none do, those that more foods would kill at a sooner natural end
function spamLeft(p: PlayerApi, spam: Spam): HealerView[] {
  const left = needing(p, spam);
  return left.length > 0 ? left : needing(p, spam, soonerEnd);
}

// the fewest foods, one a tick from the tick after `from`, that kill the healer at its soonest natural end, and that end
function soonestEnd(p: PlayerApi, spam: Spam, healer: HealerView, from: number): { foods: number; end: number } {
  let best = { foods: 0, end: Infinity };
  for (let foods = 0; foods <= (spam.mostFoods ?? MOST_FOODS); foods++) {
    const end = naturalEndFrom(spam.goal, deathAfter(p, spam, healer, { foods, from }));
    if (end < best.end) {
      best = { foods, end };
    }
  }
  return best;
}

// a runner this close can still relure an unlured healer, which searches for runners within 5 tiles
const RELURE_RANGE = 7;

/**
 * Returns whether the healer has no target and no runner is close enough to relure it, e.g. one wandering south of
 * the cannon or by the dispenser. Only these need the healer player to go out of its way (user).
 */
export function isNarnia(p: PlayerApi, healer: HealerView): boolean {
  const relurable = p.game.runners.some(
    ({ position, dying }) => !dying && chebyshev(position, healer.position) <= RELURE_RANGE,
  );
  return !healer.dying && !healer.zombie && healer.target === null && !relurable;
}

// where the player meets the healer: on the spam tile, unless it's held away or roams far from it. Teammates by the
// trap relure a roaming healer near the player there, but one elsewhere stays put (user).
function meetingTile(p: PlayerApi, spam: Spam, healer: HealerView): Tile {
  const near = (at: Tile) => chebyshev(healer.position, at) <= NEAR_SPAM;
  const roams = healer.target === null && !near(spam.at) && !(near(p.me.position) && near(EAST_TRAP));
  return (spam.heldAway?.(healer) ?? false) || roams ? healer.position : spam.at;
}

/**
 * Returns whether the wave won't end on time, by what's true as the player reaches the dispenser: two or more of the
 * healers with the ids follow it, or one of them is a narnia far from the spam tile. None of 27 such b1 waves in 400
 * ended by 75.0 (dev/w9-blue-restock-signs.ts).
 */
export function endsLate(p: PlayerApi, ids: readonly number[], spamAt: Tile): boolean {
  const watched = p.game.healers.filter(({ id, dying, zombie }) => ids.includes(id) && !dying && !zombie);
  const followers = watched.filter((healer) => followsMe(p, healer)).length;
  const farNarnia = watched.some((healer) => isNarnia(p, healer) && chebyshev(healer.position, spamAt) > NEAR_SPAM);
  return followers >= 2 || farNarnia;
}

/**
 * Returns the spam moved to the nearest narnia far from the spam tile when every healer left follows the player or is
 * such a narnia, as nothing waits on the spam tile and the followers come along (user).
 */
function spamWhere(p: PlayerApi, spam: Spam, left: readonly HealerView[]): Spam {
  const far = (healer: HealerView) => isNarnia(p, healer) && chebyshev(healer.position, spam.at) > NEAR_SPAM;
  const narnias = left.filter(far);
  if (narnias.length === 0 || !left.every((healer) => followsMe(p, healer) || far(healer))) {
    return spam;
  }
  const distance = (healer: HealerView) => chebyshev(healer.position, p.me.position);
  const [nearest] = [...narnias].sort((a, b) => distance(a) - distance(b));
  return { ...spam, at: nearest!.position, catches: [] };
}

/**
 * Returns the natural end of the spam if it starts on the tick: the player feeds the healers that need food on the spam
 * tile, then those held away, one food a tick and 2 tiles a tick between them, or 1 to catch a narnia. Each gets the
 * fewest foods that kill it at its soonest natural end, from its counted poison. A spam that starts elsewhere (e.g. at
 * the dispenser with a follower) feeds the healers nearest the start first.
 */
export function spamEnd(p: PlayerApi, given: Spam, from: number, start?: Tile): number {
  const spam = spamWhere(p, given, needing(p, given));
  const first = start ?? spam.at;
  const order = needing(p, spam)
    .map((healer) => ({ healer, at: meetingTile(p, spam, healer) }))
    .sort((a, b) => chebyshev(a.at, first) - chebyshev(b.at, first) || spam.group(a.healer) - spam.group(b.healer));
  let tick = from;
  let at = first;
  let end = spam.goal;
  for (const { healer, at: meet } of order) {
    // the player runs 2 tiles a tick, and a narnia may walk 1 a tick away from it
    tick += Math.ceil(chebyshev(at, meet) / (isNarnia(p, healer) ? 1 : 2));
    at = meet;
    const soonest = soonestEnd(p, spam, healer, tick);
    tick += soonest.foods;
    end = Math.max(end, soonest.end);
  }
  return end;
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
function spamTarget(p: PlayerApi, spam: Spam, left: readonly HealerView[], rps: readonly Rp[]): HealerView | null {
  const distance = (healer: HealerView) => chebyshev(healer.position, p.me.position);
  // a sprayed rp that starts to roam off goes first, before it leaves reach (user)
  const queued = left.filter(({ id }) => rps.some((rp) => rp.id === id));
  const leaving = queued.find((healer) => chebyshev(healer.nextPosition, p.me.position) > distance(healer));
  const spammed = leaving ?? queued.find(({ id }) => id === rps[0]?.id);
  if (spammed !== undefined) {
    return spammed;
  }
  // a follower comes along to the spam tile and gets no food until it reaches the player (user). One a wall stops
  // (e.g. west of W9's crevice) never reaches it.
  const stuck = (healer: HealerView) => sameTile(healer.nextPosition, healer.position);
  const coming = (healer: HealerView) => followsMe(p, healer) && distance(healer) > 1 && !stuck(healer);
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
  return firstByGroup(p, spam, inReach.length > 0 ? inReach : candidates);
}

// the healer first by its group, then nearest, or one beside the player first when the spam stays put
function firstByGroup(p: PlayerApi, spam: Spam, healers: readonly HealerView[]): HealerView | null {
  const distance = (healer: HealerView) => chebyshev(healer.position, p.me.position);
  const byGroup = (a: HealerView, b: HealerView) => spam.group(a) - spam.group(b) || distance(a) - distance(b);
  const beside = healers.filter((healer) => besideMe(p, healer));
  return [...(spam.stayPut && beside.length > 0 ? beside : healers)].sort(byGroup)[0] ?? null;
}

/** Returns whether the healer stands still beside the player, north, south, east or west, where a feed needs no step. */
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

// a follower that stopped following within this many tiles of the player sprayed it, a run's tick ago at most
const SPRAYED_WITHIN = 3;

// the followers that reached the player since the last check: those beside the player, and those that sprayed it
function reachedRps(p: PlayerApi, left: readonly HealerView[], followers: ReadonlySet<number>): Rp[] {
  const near = (healer: HealerView, within: number) => chebyshev(healer.position, p.me.position) <= within;
  const sprayed = (healer: HealerView) =>
    followers.has(healer.id) && !followsMe(p, healer) && near(healer, SPRAYED_WITHIN);
  const beside = (healer: HealerView) => followsMe(p, healer) && near(healer, 1);
  return left.filter((healer) => sprayed(healer) || beside(healer)).map(({ id }) => ({ id, at: p.me.position }));
}

// Keeps the call's food and stocks up the free slots, which gives some of each food in case the call changes again,
// in one click (user)
function* restockMix(h: HealerApi): ScriptSteps {
  yield* destroyOtherFood(h);
  yield* h.stockPoison();
}

// how close to the player's way a healer gets an rp on the way
const ON_THE_WAY = 3;

/**
 * Returns the tile beside a standing healer that the player feeds it from on the way: the one it reaches soonest, then
 * the one nearest the way on, e.g. (43,36) for a healer on (42,36) on the way south, or (42,30) for one in the pocket on
 * (42,31) when it's an even number of tiles away (user). Null for a moving healer, which a feed click chases.
 */
function feedSide(p: PlayerApi, healer: HealerView, on: Tile): Tile | null {
  if (!sameTile(healer.nextPosition, healer.position)) {
    return null;
  }
  const ticksTo = (side: Tile) => {
    const landing = p.previewLandings(p.clicks.walk(side)).findIndex((at) => sameTile(at, side));
    return sameTile(side, p.me.position) ? 0 : landing === -1 ? Infinity : landing + 1;
  };
  const { x, y } = healer.position;
  const [best] = [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)]
    .filter((side) => p.game.isWalkable(side))
    .map((side) => ({ side, ticks: ticksTo(side), left: chebyshev(side, on) }))
    .filter(({ ticks }) => ticks !== Infinity)
    .sort((a, b) => a.ticks - b.ticks || a.left - b.left);
  return best?.side ?? null;
}

/** Where {@link rpOnTheWay} walks, until when it feeds, which healers and from how far. */
export interface OnTheWay {
  readonly to: Tile;
  readonly until: number;
  readonly only?: (healer: HealerView) => boolean;
  readonly reach?: (healer: HealerView) => number;
}

/**
 * Walks to the dispenser as {@link rpOnTheWay} does, a tick at a time on {@link restockStep}'s way when `around`, which
 * keeps the player out of the trap's healers' sight (user).
 */
export function* rpToTheDispenser(
  h: HealerApi,
  spam: Spam,
  { around, ...onTheWay }: Omit<OnTheWay, "to"> & { readonly around: boolean },
): ScriptSteps {
  for (;;) {
    const to = around ? restockStep(h) : HEALER_DISPENSER;
    yield* rpOnTheWay(h, spam, { ...onTheWay, to });
    if (sameTile(to, HEALER_DISPENSER) || h.time >= onTheWay.until - HALF_TICK) {
      return;
    }
  }
}

/**
 * Walks to the tile around runners, feeding a food at a time to the healers within 3 tiles that would outlive the goal,
 * e.g. those lured to the cannon on the way to the dispenser (user). It returns on the tile or at the time, so the next click (e.g. a
 * take) can queue during the rest of the walk. `only` limits which healers, e.g. to leave lured ones alone, and `reach`
 * sets how far the player goes for one, e.g. further for a narnia.
 */
export function* rpOnTheWay(
  h: HealerApi,
  spam: Spam,
  { to, until, only = () => true, reach = () => ON_THE_WAY }: OnTheWay,
): ScriptSteps {
  // an object's tile, e.g. the dispenser, is reached beside it
  while ((chebyshev(h.me.position, to) > 1 || h.me.destination !== null) && h.time < until) {
    // a player out of the call's food walks on
    const fed = h.heard !== null && h.me.count(h.heard) > 0;
    const [near] = needing(h, spam).filter(
      (healer) => fed && only(healer) && !healer.stunned && chebyshev(healer.position, h.me.position) <= reach(healer),
    );
    if (near === undefined) {
      // the run passes runners on their way to the trap, and a bumped one loses its timing (e.g. on x=45)
      yield* stepOffRunnerPaths(h, to, { plan: true });
    } else {
      const side = feedSide(h, near, to);
      if (side !== null && !sameTile(h.me.position, side) && h.heard !== null) {
        // the feed keeps the walk's path until it runs out, so it lands from that side as the player arrives
        yield* h.send(h.clicks.walk(side), h.clicks.feed(near.id, h.heard as PoisonFood));
        continue;
      }
      const tick = h.game.tick;
      yield* feedUpTo(h, near.id, 1, { deadline: until });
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
 * a row. With none in reach, it waits on the spam tile or a catch, and goes from there after the nearest. Out of the
 * call's food, e.g. after the call holding the spam changes, it restocks a mix of foods (user).
 */
export function* spamToTheEnd(h: HealerApi, spam: Spam): ScriptSteps {
  // the followers that reached the player, spammed in turn (user)
  let rps: Rp[] = [];
  let followers = new Set<number>();
  const unheld = new UnheldTargets();
  const heading = new SpamHeading(h);
  for (;;) {
    const call = yield* h.hearCall();
    const left = spamLeft(h, spam);
    if (left.length > 0 && h.me.count(call) === 0) {
      h.note("restocked late");
      yield* h.walkTo(HEALER_DISPENSER);
      yield* restockMix(h);
      continue;
    }
    if (left.length === 0) {
      if (h.game.healersKilled >= h.game.healersTotal) {
        return;
      }
      yield* waitForHealers(h, spam);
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
      yield* sameTile(h.me.destination ?? h.me.position, at) ? h.wait() : h.send(h.clicks.walk(at));
      continue;
    }
    const tick = h.game.tick;
    // around runners, the target is picked again each tick, since a runner's way can hold its feed for long
    const aroundRunners = () => feedAroundRunners(h, target.id, 1, { ...SPAM_GUARD, deadline: h.time + TICK });
    yield* spam.aroundRunners ? aroundRunners() : feedUpTo(h, target.id, 1);
    // a feed that can't start returns at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// Waits on the spam tile for healers to need food. Healers out of view, e.g. after a late restock, are still by it.
function* waitForHealers(h: HealerApi, spam: Spam): ScriptSteps {
  const away = chebyshev(h.me.position, spam.at) > SPAM_REACH;
  const heading = sameTile(h.me.destination ?? h.me.position, spam.at);
  yield* away && !heading ? h.send(h.clicks.walk(spam.at)) : h.wait();
}
