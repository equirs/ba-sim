import type { HealerApi, HealerView, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";
import { NORTH_OF_TRAP } from "../tiles";
import { feedAroundRunners } from "./healers";
import { deathTick, regenOn, type PoisonEstimate, type PoisonTracker } from "./poison";
import { healersOut } from "./wave-end";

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
    }
  | { readonly owed: true }
) & {
  readonly from: number;
  readonly until: number;
  /** How far from the player a healer gets fed from the hold tile, chased or caught up on. */
  readonly reach?: number;
  /** Whether a catch-up also uses spare food on healers that would outlive the code's end. */
  readonly extra?: true;
  readonly toHold?: true;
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

const TICK = 0.6;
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
          ? Array.from({ length: step.foods }, (_, i) => Math.round(step.from / TICK) + 1 + i)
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
      yield* feedFrom(h, play, { id: step.healer, until, reach: step.reach ?? 1 });
    } else if (withinReach(h, step.healer, step.reach ?? Infinity)) {
      yield* feedAroundRunners(h, step.healer, owed(h, play, step.healer), { deadline: until });
    }
  }
  const spot = play.hold();
  if (step.toHold === true && !sameTile(h.me.position, spot)) {
    yield* h.send(h.clicks.walk(spot));
  }
}

// the planned foods the healer hasn't eaten, with all of them for one not out yet and none for one that died
function owed(h: HealerApi, play: CodePlay, id: number): number {
  const healer = h.game.healers.find((candidate) => candidate.id === id);
  if (healer === undefined) {
    return id > healersOut(h) ? (play.foods.get(id) ?? 0) : 0;
  }
  return healer.dying ? 0 : Math.max(0, (play.foods.get(id) ?? 0) - healer.foodsEaten);
}

// whether the healer is out and no further from the player than the reach, or not out yet
function withinReach(h: HealerApi, id: number, reach: number): boolean {
  const healer = h.game.healers.find((candidate) => candidate.id === id);
  return healer === undefined || chebyshev(healer.position, h.me.position) <= reach;
}

// Feeds a food at a time to the owed healers within reach, those that would outlive the code's end first, then the
// nearest, and waits while the others are away, until every one is fed or time's up. With extra foods, every healer that
// would outlive the code's end gets the call's food left over from the code.
function* catchUp(h: HealerApi, play: CodePlay, step: CodeStep): ScriptSteps {
  const { until, reach = REACH, extra = false } = step;
  const allOwed = () => [...play.foods.keys()].reduce((sum, id) => sum + owed(h, play, id), 0);
  const spare = () => h.heard !== null && h.me.count(h.heard) > allOwed();
  const owing = () =>
    h.game.healers
      .map(({ id }) => id)
      .filter((id) => owed(h, play, id) > 0 || (extra && spare() && diesAfter(h, play, id)));
  const distance = (id: number) => {
    const healer = h.game.healers.find((candidate) => candidate.id === id);
    return healer === undefined ? Infinity : chebyshev(healer.position, h.me.position);
  };
  const reachable = (id: number) =>
    distance(id) <= reach &&
    h.game.healers.some(({ id: other, position }) => other === id && chebyshev(position, NORTH_OF_TRAP) > TRAP_CLEAR);
  const late = (id: number) => (diesAfter(h, play, id) ? 0 : 1);
  while (owing().length > 0 && h.time < until - TICK / 2) {
    const [id] = owing()
      .filter(reachable)
      .sort((a, b) => late(a) - late(b) || distance(a) - distance(b) || a - b);
    const tick = h.game.tick;
    if (id !== undefined) {
      yield* intercept(h, id, until);
    }
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// Feeds the healer one food, standing beside the tile it steps to when it walks, since a click on a walking healer only
// lands once the player catches it
function* intercept(h: HealerApi, id: number, until: number): ScriptSteps {
  const before = h.game.healers.find((healer) => healer.id === id)?.foodsEaten ?? 0;
  for (;;) {
    const healer = h.game.healers.find((candidate) => candidate.id === id && !candidate.dying);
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
  const healer = h.game.healers.find((candidate) => candidate.id === id && !candidate.dying);
  return healer !== undefined && deathTick(estimateOf(h, play, healer), h.game.tick) > play.end;
}

type HoldAction = { readonly feed: number } | "walk" | "leave";

// Feeds an owed healer within reach, or the step's healer where it stands still, or holds the tile while it comes. One
// fed already that walks off is left to a catch-up.
function holdAction(h: HealerApi, play: CodePlay, id: number, reach: number): HoldAction {
  const healer = h.game.healers.find((candidate) => candidate.id === id && !candidate.dying);
  const near = nearOwed(h, play, id, reach);
  if (near !== undefined) {
    return { feed: near };
  }
  if (healer === undefined) {
    return "walk";
  }
  const spot = play.hold();
  const settled = h.game.tick - healer.spawnedOn >= SETTLE_TICKS;
  const coming = chebyshev(healer.nextPosition, spot) <= COMING;
  if (settled && sameTile(healer.nextPosition, healer.position) && coming) {
    return { feed: id };
  }
  const leaving = healer.foodsEaten > 0 && chebyshev(healer.nextPosition, spot) > chebyshev(healer.position, spot);
  return coming && !leaving ? "walk" : "leave";
}

// Feeds the healer from the hold tile until it's fed, it turns away or the time is up
function* feedFrom(
  h: HealerApi,
  play: CodePlay,
  { id, until, reach }: { id: number; until: number; reach: number },
): ScriptSteps {
  while (owed(h, play, id) > 0 && h.time < until - TICK / 2) {
    const action = holdAction(h, play, id, reach);
    if (action === "leave") {
      return;
    }
    if (action === "walk") {
      const spot = play.hold();
      yield* sameTile(h.me.position, spot) ? h.wait() : h.send(h.clicks.walk(spot));
    } else {
      yield* h.send(h.clicks.feed(action.feed, yield* h.hearCall()));
    }
  }
}

function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// The owed healer within reach of the player, the one given first, then the oldest. While the one given waits for its
// first food, others are fed only standing north, south, east or west of the player, since a step away can cost the
// fresh spawn's poison timer.
function nearOwed(h: HealerApi, play: CodePlay, first: number, reach: number): number | undefined {
  const fresh = !h.game.healers.some(({ id, foodsEaten }) => id === first && foodsEaten > 0);
  const within = ({ id, position, nextPosition }: HealerView) =>
    fresh && id !== first
      ? manhattan(position, h.me.position) === 1 && sameTile(nextPosition, position)
      : chebyshev(position, h.me.position) <= reach;
  const near = (id: number) =>
    owed(h, play, id) > 0 && h.game.healers.some((healer) => healer.id === id && within(healer));
  return [first, ...[...play.foods.keys()].sort((a, b) => a - b)].find(near);
}
