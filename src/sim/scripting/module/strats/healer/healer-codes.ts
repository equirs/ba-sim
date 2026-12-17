import type { HealerApi, HealerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, manhattan, sameTile, tile } from "../../core/tile";
import { NORTH_OF_TRAP } from "../../tiles";
import { feedAroundRunners, feedUpTo, feedWithOneClick } from "./healers";
import { keepOffDefender } from "../moving/phasing";
import { deathTick, regenOn, type PoisonEstimate, type PoisonTracker } from "../penance/poison";
import { TICK, waveTick } from "../../core/time";
import { livingHealer } from "../penance/last-seen";
import { followsMe } from "../penance/healer-targets";

/**
 * A step of a healer's code, clicked from a time until another: more foods for a healer by spawn order, or the foods
 * each healer nearby is still owed from earlier steps. Then a walk to the hold tile for the next spawn. A step can end
 * past the next one's start, which then waits.
 */
export type CodeStep = (
  | {
      readonly healer: number;
      readonly foods: number;
      /** Whether the player feeds from the hold tile, which blocks a healer walking past. Else the player chases. */
      readonly hold?: true;

      /** Whether the player follows a healer that walks off the hold tile, clicking it each tick until it's fed. */
      readonly follow?: true;
      /** Whether the hold feeds only this healer, leaving the others owed food for later steps. */
      readonly alone?: true;
      /** Whether the player clicks a coming healer once its next step is right beside them, so the food lands as it arrives. */
      readonly meet?: true;
      /**
       * Whether the player stops on the way to the hold tile while the fresh healer chases them, so walking away doesn't
       * make its first food late (user).
       */
      readonly waitFirst?: true;
      /** Whether a following player chases a fresh healer that walks off the hold after a teammate, since it won't come back. */
      readonly chaseLured?: true;
      /**
       * An older healer the hold also feeds its owed food within reach once the step's healer is fed, e.g. one whose
       * death frees the cap for the next spawn.
       */
      readonly alsoFeeds?: { readonly healer: number; readonly reach: number };
    }
  | { readonly owed: true }
) & {
  readonly from: number;
  readonly until: number;
  /** How far from the player a healer gets fed from the hold tile, chased or caught up on. */
  readonly reach?: number;
  /** Whether a catch-up also uses spare food on healers that would outlive the code's end. */
  readonly extra?: true;
  /** Catches up only healers that have eaten fewer foods than this, e.g. the fewest a healer can die on time with. */
  readonly minimum?: number;
  /** Whether a chase goes straight for the healer, even through a runner's way, e.g. where bumps do little harm. */
  readonly direct?: true;
  /** Whether a chase clicks the healer once, not each tick (e.g. user's W7 X 3x run-up). */
  readonly oneClick?: true;
  readonly toHold?: true;
  /** Whether `toHold` skips the walk when the time runs out with the step's healer beside the player, who keeps feeding it. */
  readonly stay?: true;
};

/** A code being played: the foods each healer gets in the steps so far, by spawn order, and how to play the rest. */
export interface CodePlay {
  readonly foods: Map<number, number>;
  /** The code's best end tick, which a healer that would die later needs food for first. */
  readonly end: number;
  /** Counts the healers' hitsplats. The script updates it every tick. */
  readonly tracker: PoisonTracker;
  /** Returns the tile to feed fresh healers from. */
  readonly hold: () => Tile;
}

// how close a healer stays to the hold tile to be worth waiting for
const COMING = 5;
// a fresh spawn stands still for its first ticks
const SETTLE_TICKS = 3;
// how far the player goes after an owed healer, which comes back to a player once it tags a runner (user)
const REACH = 4;
// a healer this close to the trap food is left alone, since the player would block runners on their way to it
const TRAP_CLEAR = 1;

/** Plays the steps in order, each from its time. */
export function* playCode(h: HealerApi, play: CodePlay, steps: readonly CodeStep[]): ScriptSteps {
  for (const step of steps) {
    yield* h.waitUntilTime(step.from);
    yield* playStep(h, play, step);
  }
}

/**
 * Returns the tick the last healer dies on, from the counted hitsplats and the steps' foods still to come, which land a
 * tick after the click.
 */
export function lastHealerDeath(h: HealerApi, play: CodePlay, steps: readonly CodeStep[]): number {
  const now = h.game.tick;
  const deaths = h.game.healers
    .filter(({ dying }) => !dying)
    .map((healer) => {
      const fedOn = steps.flatMap((step) =>
        "healer" in step && step.healer === healer.id
          ? Array.from({ length: step.foods }, (_, i) => waveTick(step.from) + 1 + i)
          : [],
      );
      return deathTick(estimateOf(h, play, healer), now, (tick) => regenOn(healer, tick), fedOn);
    });
  return Math.max(now, ...deaths);
}

function* playStep(h: HealerApi, play: CodePlay, step: CodeStep): ScriptSteps {
  const { until } = step;
  if ("owed" in step) {
    yield* catchUp(h, play, step);
  } else {
    play.foods.set(step.healer, (play.foods.get(step.healer) ?? 0) + step.foods);
    if (step.hold === true) {
      const [follow, alone, meet] = [step.follow === true, step.alone === true, step.meet === true];
      const [waitFirst, chaseLured, alsoFeeds] = [step.waitFirst === true, step.chaseLured === true, step.alsoFeeds];
      const hold = {
        id: step.healer,
        until,
        reach: step.reach ?? 1,
        follow,
        alone,
        meet,
        waitFirst,
        chaseLured,
        ...(alsoFeeds === undefined ? {} : { alsoFeeds }),
      };
      yield* feedFrom(h, play, hold);
    } else {
      yield* untilSeen(h, play, step.healer, until);
      if (withinReach(h, step.healer, step.reach ?? Infinity)) {
        yield* chase(h, step, owed(h, play, step.healer));
      }
    }
  }
  const spot = play.hold();
  if (step.toHold === true && !sameTile(h.me.position, spot) && !stillFeeding(h, step)) {
    yield* h.send(keepOffDefender(h, h.clicks.walk(spot)));
  }
}

// a step out of time with its healer alive beside the player, who keeps feeding it from here
function stillFeeding(h: HealerApi, step: CodeStep): boolean {
  const healer = "owed" in step || step.stay !== true ? undefined : h.game.healer(step.healer);
  return (
    healer !== undefined &&
    !healer.dying &&
    h.time >= step.until - TICK / 2 &&
    chebyshev(healer.position, h.me.position) <= 1
  );
}

// whether the healer is out but the player hasn't seen it yet, e.g. one spawned out of render range
function unseen(h: HealerApi, play: CodePlay, id: number): boolean {
  return id <= h.game.healersOut && h.game.healer(id) === undefined && play.tracker.lastSeen(id) === undefined;
}

// Walks toward the hold tile while the healer is out but not yet seen, which meets one coming from its spawn
function* untilSeen(h: HealerApi, play: CodePlay, id: number, until: number): ScriptSteps {
  while (unseen(h, play, id) && h.time < until - TICK / 2) {
    const spot = play.hold();
    const heading = sameTile(h.me.destination ?? h.me.position, spot);
    yield* heading ? h.wait() : h.send(keepOffDefender(h, h.clicks.walk(spot)));
  }
}

// The planned foods the healer hasn't eaten, with all of them for one not out yet or not yet seen, and none for one that
// died. One out of view counts as it was last seen.
function owed(h: HealerApi, play: CodePlay, id: number): number {
  const healer = h.game.healer(id) ?? play.tracker.lastSeen(id);
  if (healer === undefined) {
    return id > h.game.healersOut || unseen(h, play, id) ? (play.foods.get(id) ?? 0) : 0;
  }
  return healer.dying ? 0 : Math.max(0, (play.foods.get(id) ?? 0) - healer.foodsEaten);
}

// whether the healer is out and no further from the player than the reach, or not out yet
function chase(h: HealerApi, step: CodeStep & { readonly healer: number }, foods: number): ScriptSteps<number> {
  const options = { deadline: step.until };
  if (step.oneClick === true) {
    return feedWithOneClick(h, step.healer, foods, options);
  }
  return step.direct === true
    ? feedUpTo(h, step.healer, foods, options)
    : feedAroundRunners(h, step.healer, foods, options);
}

function withinReach(h: HealerApi, id: number, reach: number): boolean {
  const healer = h.game.healer(id);
  return healer === undefined || chebyshev(healer.position, h.me.position) <= reach;
}

// Feeds a food at a time to the owed healers within reach, those that would outlive the code's end first, then the
// nearest, and waits while the others are away, until every one is fed or time's up. With extra foods, every healer that
// would outlive the code's end gets the call's food left over from the code.
function* catchUp(h: HealerApi, play: CodePlay, step: CodeStep): ScriptSteps {
  const { until, reach = REACH, extra = false, minimum = Infinity } = step;
  const short = (id: number) => (h.game.healer(id)?.foodsEaten ?? 0) < minimum;
  const allOwed = () => [...play.foods.keys()].reduce((sum, id) => sum + owed(h, play, id), 0);
  const spare = () => h.heard !== null && h.me.count(h.heard) > allOwed();
  const owing = () =>
    h.game.healers
      .map(({ id }) => id)
      .filter((id) => (owed(h, play, id) > 0 && short(id)) || (extra && spare() && diesAfter(h, play, id)));
  const distance = (id: number) => {
    const healer = h.game.healer(id);
    return healer === undefined ? Infinity : chebyshev(healer.position, h.me.position);
  };
  // a direct catch-up doesn't mind blocking runners on their way to the trap food
  const clear = (position: Tile) => step.direct === true || chebyshev(position, NORTH_OF_TRAP) > TRAP_CLEAR;
  const reachable = (id: number) =>
    distance(id) <= reach && h.game.healers.some(({ id: other, position }) => other === id && clear(position));
  const late = (id: number) => (diesAfter(h, play, id) ? 0 : 1);
  while (owing().length > 0 && h.time < until - TICK / 2) {
    const [id] = owing()
      .filter(reachable)
      .sort((a, b) => late(a) - late(b) || distance(a) - distance(b) || a - b);
    const tick = h.game.tick;
    if (id !== undefined) {
      yield* step.direct === true ? feedUpTo(h, id, 1, { deadline: until }) : intercept(h, id, until);
    }
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// Feeds the healer one food, standing beside the tile it steps to when it walks, since a click on a walking healer only
// lands once the player catches it
function* intercept(h: HealerApi, id: number, until: number): ScriptSteps {
  const before = h.game.healer(id)?.foodsEaten ?? 0;
  for (;;) {
    const healer = livingHealer(h, id);
    if (healer === undefined || healer.foodsEaten > before || h.time >= until - TICK / 2) {
      return;
    }
    const walking = !sameTile(healer.nextPosition, healer.position);
    if (!walking || manhattan(healer.position, h.me.position) === 1) {
      yield* h.send(h.clicks.feed(id, yield* h.hearCall()));
    } else {
      const ahead = besideOf(h, healer.nextPosition);
      yield* sameTile(ahead, h.me.position) ? h.wait() : h.send(h.clicks.walk(ahead));
    }
  }
}

// the closest walkable tile north, south, east or west of the target
function besideOf(h: HealerApi, target: Tile): Tile {
  const around = [
    tile(target.x, target.y + 1),
    tile(target.x, target.y - 1),
    tile(target.x + 1, target.y),
    tile(target.x - 1, target.y),
  ].filter((t) => h.game.isWalkable(t));
  return around.reduce((best, t) => (manhattan(h.me.position, t) < manhattan(h.me.position, best) ? t : best));
}

// the healer's counted hitpoints and poison, with this tick's hitsplats
function estimateOf(h: HealerApi, play: CodePlay, healer: HealerView): PoisonEstimate {
  play.tracker.update(h.game.tick, h.game.healers);
  return play.tracker.estimate(healer);
}

// whether the healer's hitpoints and poison play out to a death after the code's end
function diesAfter(h: HealerApi, play: CodePlay, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && deathTick(estimateOf(h, play, healer), h.game.tick) > play.end;
}

type HoldAction = { readonly feed: number } | "walk" | "stop" | "leave";

// a hold step being played, for the healer with the spawn order
interface Hold {
  readonly id: number;
  readonly until: number;
  readonly reach: number;
  readonly follow: boolean;
  readonly alone: boolean;
  readonly meet: boolean;
  readonly waitFirst: boolean;
  readonly chaseLured: boolean;
  readonly alsoFeeds?: { readonly healer: number; readonly reach: number };
}

// Feeds an owed healer within reach, or the step's healer where it stands still, or holds the tile while it comes. One
// fed already that walks off is left to a catch-up.
function holdAction(h: HealerApi, play: CodePlay, hold: Hold): HoldAction {
  const near = nearOwed(h, play, hold);
  if (near !== undefined) {
    return { feed: near };
  }
  const healer = livingHealer(h, hold.id);
  return healer === undefined ? "walk" : heldHealerAction(h, healer, hold, play.hold());
}

// feeds the step's healer, waits for it while it comes, or leaves it walking away
function heldHealerAction(h: HealerApi, healer: HealerView, hold: Hold, spot: Tile): HoldAction {
  const coming = chebyshev(healer.nextPosition, spot) <= COMING;
  if (feedsNow(h, healer, hold, coming)) {
    return { feed: healer.id };
  }
  const fresh = healer.foodsEaten === 0;
  const away = chebyshev(healer.nextPosition, spot) > chebyshev(healer.position, spot);
  if (hold.chaseLured && fresh && away && chasesTeammate(h, healer)) {
    return "leave";
  }
  if (hold.waitFirst && fresh && followsMe(h, healer)) {
    return "stop";
  }
  return coming && (fresh || !away) ? "walk" : "leave";
}

function chasesTeammate(h: HealerApi, { target }: HealerView): boolean {
  return target?.kind === "player" && !sameTile(target.position, h.me.position);
}

// Whether the healer is ready for its food: settled and standing still near the hold, or with `meet`, a fresh one on or
// stepping onto a tile north, south, east or west of the player, where the food lands without the player moving
function feedsNow(h: HealerApi, healer: HealerView, hold: Hold, coming: boolean): boolean {
  const still = sameTile(healer.nextPosition, healer.position);
  if (hold.meet && healer.foodsEaten === 0 && manhattan(healer.nextPosition, h.me.position) === 1) {
    return true;
  }
  return h.game.tick - healer.spawnedOn >= SETTLE_TICKS && still && coming;
}

// Feeds the healer from the hold tile until it's fed, it turns away or the time is up. With `follow`, one that turns away
// gets clicked each tick, which closes on it as it walks.
function* feedFrom(h: HealerApi, play: CodePlay, hold: Hold): ScriptSteps {
  const { id, until, follow } = hold;
  while (owed(h, play, id) > 0 && h.time < until - TICK / 2) {
    const action = holdAction(h, play, hold);
    if (action === "leave") {
      if (follow) {
        yield* feedUpTo(h, id, owed(h, play, id), { deadline: until });
      }
      return;
    }
    if (action === "walk") {
      const spot = play.hold();
      yield* sameTile(h.me.position, spot) ? h.wait() : h.send(keepOffDefender(h, h.clicks.walk(spot)));
    } else if (action === "stop") {
      yield* h.me.destination === null ? h.wait() : h.send(h.clicks.walk(h.me.position));
    } else {
      const target = h.game.healer(action.feed);
      yield* h.send(keepOffDefender(h, h.clicks.feed(action.feed, yield* h.hearCall()), target));
    }
  }
}

// Returns the owed healer to feed from the hold. While the hold's healer waits for its first food, it gets clicked once
// its next step comes beside the player, so the click doesn't pull them off a pinning tile (user), and others only
// standing north, south, east or west of the player, since a step away can cost the fresh spawn's poison timer. Once
// it's fed, older owed healers within reach go first, e.g. a 48s's last foods before the 54s's (user).
function nearOwed(h: HealerApi, play: CodePlay, { id: first, reach, alone, alsoFeeds }: Hold): number | undefined {
  const fresh = !h.game.healers.some(({ id, foodsEaten }) => id === first && foodsEaten > 0);
  const beside = (at: Tile) => manhattan(at, h.me.position) <= 1;
  const within = ({ id, position, nextPosition }: HealerView) => {
    if (!fresh) {
      const most = id === alsoFeeds?.healer ? Math.max(reach, alsoFeeds.reach) : reach;
      return chebyshev(position, h.me.position) <= most;
    }
    return id === first
      ? beside(nextPosition) || beside(position)
      : manhattan(position, h.me.position) === 1 && sameTile(nextPosition, position);
  };
  const near = (id: number) =>
    owed(h, play, id) > 0 && h.game.healers.some((healer) => healer.id === id && within(healer));
  const others = alone ? [] : [...play.foods.keys()].sort((a, b) => a - b);
  const older = others.filter((id) => id < first && outlivesHeld(h, play, id, first));
  const order = fresh ? [first, ...others] : [...older, first, ...others.filter((id) => id > first)];
  return order.find(near);
}

// Whether the older healer, with no more food, outlives the hold's healer pinned by the hold tile once the player walks
// back and that one's owed foods land a tick apart. Past that, more food on a wandering healer can't bring the end sooner
// (user). Before the last spawn, the deaths set the spawns instead.
function outlivesHeld(h: HealerApi, play: CodePlay, olderId: number, heldId: number): boolean {
  const older = livingHealer(h, olderId);
  const held = livingHealer(h, heldId);
  if (older === undefined || held === undefined || h.game.healersOut < h.game.healersTotal) {
    return true;
  }
  const pinned = sameTile(held.nextPosition, held.position) && chebyshev(held.position, play.hold()) <= 1;
  if (!pinned) {
    return true;
  }
  const now = h.game.tick;
  // the player runs 2 tiles a tick back to beside it
  const back = Math.ceil(Math.max(0, chebyshev(held.position, h.me.position) - 1) / 2);
  const spam = Array.from({ length: owed(h, play, heldId) }, (_, i) => now + back + 1 + i);
  const heldDeath = deathTick(estimateOf(h, play, held), now, (tick) => regenOn(held, tick), spam);
  const olderDeath = deathTick(estimateOf(h, play, older), now, (tick) => regenOn(older, tick));
  return olderDeath > heldDeath;
}
