import type { HealerApi, HealerView, ScriptSteps, Tile } from "../../core/api";
import { hearOrGuessPoison } from "../calls/unheard-calls";
import { chebyshev, manhattan, sameTile, tile } from "../../core/tile";
import { NORTH_OF_TRAP } from "../../tiles";
import type { CodePlay, CodeStep } from "./code-steps";
import { feedAroundRunners, feedUpTo, feedWithOneClick } from "./healers";
import { letLand } from "../movement/landing";
import { keepOffDefender } from "../movement/phasing";
import { deathTick, regenOn, type PoisonEstimate } from "../penance/poison";
import { TICK, waveTick } from "../../core/time";
import { livingHealer } from "../penance/last-seen";
import { followsMe } from "../penance/healer-targets";

// how close a healer must stay to the hold tile to be worth waiting for
const COMING = 5;
// a fresh spawn stands still for its first ticks
const SETTLE_TICKS = 3;
// how far the player goes for an owed healer, which comes back to a player once it tags a runner
const REACH = 4;
// a healer this close to the trap food is left alone, since feeding it would block runners on their way there
const TRAP_CLEAR = 1;

/**
 * Plays the steps in order, each from its time.
 *
 * @category Healer codes
 */
export function* playCode(h: HealerApi, play: CodePlay, steps: readonly CodeStep[]): ScriptSteps {
  for (const step of steps) {
    yield* h.waitUntilTime(step.from);
    yield* playStep(h, play, step);
  }
}

/**
 * Returns the tick the last healer dies on, from the counted hitsplats and the steps' foods still to come, which each
 * land a tick after the click.
 *
 * @category Healer codes
 */
export function lastHealerDeathTick(h: HealerApi, play: CodePlay, steps: readonly CodeStep[]): number {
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
    yield* letLand(h);
    yield* h.send(keepOffDefender(h, h.clicks.walk(spot)));
  }
}

// whether a step ran out of time with its healer alive beside the player, who keeps feeding it from there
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

// walks toward the hold tile while the healer is out but not yet seen, which meets one coming from its spawn
function* untilSeen(h: HealerApi, play: CodePlay, id: number, until: number): ScriptSteps {
  while (unseen(h, play, id) && h.time < until - TICK / 2) {
    const spot = play.hold();
    const heading = sameTile(h.me.destination ?? h.me.position, spot);
    yield* heading ? h.wait() : h.send(keepOffDefender(h, h.clicks.walk(spot)));
  }
}

// The planned foods the healer hasn't eaten: all of them if it isn't out or hasn't been seen yet, and none if it died.
// A healer out of view counts as it was last seen.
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

// Feeds the owed healers in reach one food at a time, until each one is fed or time runs out. Healers that would
// outlive the code's end go first, then the nearest. With `extra`, called food left over from the code goes to every
// healer that would outlive the code's end.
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
  // a direct catch-up can block runners on their way to the trap food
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

// Feeds the healer one food. If it's walking, stands beside the tile it's stepping to, since a click on a walking
// healer only lands once the player catches it.
function* intercept(h: HealerApi, id: number, until: number): ScriptSteps {
  const before = h.game.healer(id)?.foodsEaten ?? 0;
  for (;;) {
    const healer = livingHealer(h, id);
    if (healer === undefined || healer.foodsEaten > before || h.time >= until - TICK / 2) {
      return;
    }
    const walking = !sameTile(healer.nextPosition, healer.position);
    if (!walking || manhattan(healer.position, h.me.position) === 1) {
      yield* h.send(h.clicks.feed(id, yield* hearOrGuessPoison(h)));
    } else {
      const ahead = besideOf(h, healer.nextPosition);
      yield* sameTile(ahead, h.me.position) ? h.wait() : h.startWalking(ahead);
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

// whether the healer's hitpoints and poison lead to a death after the code's end
function diesAfter(h: HealerApi, play: CodePlay, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && deathTick(estimateOf(h, play, healer), h.game.tick) > play.endTick;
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

// Feeds an owed healer in reach, feeds the step's healer where it stands still, or holds the tile while it approaches.
// A healer that's already fed and walks off is left to a catch-up.
function holdAction(h: HealerApi, play: CodePlay, hold: Hold): HoldAction {
  const near = nearOwed(h, play, hold);
  if (near !== undefined) {
    return { feed: near };
  }
  const healer = livingHealer(h, hold.id);
  return healer === undefined ? "walk" : heldHealerAction(h, healer, hold, play.hold());
}

// feeds the step's healer, waits for it while it approaches, or lets it walk away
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

// Whether to feed the healer now. It has to stand still near the hold tile. With `meet`, a fresh healer beside the
// player also counts, since the food lands without the player moving.
function feedsNow(h: HealerApi, healer: HealerView, hold: Hold, coming: boolean): boolean {
  const still = sameTile(healer.nextPosition, healer.position);
  if (hold.meet && healer.foodsEaten === 0 && manhattan(healer.nextPosition, h.me.position) === 1) {
    return true;
  }
  return h.game.tick - healer.spawnedOn >= SETTLE_TICKS && still && coming;
}

// Feeds the healer from the hold tile until it's fed, it turns away or time runs out. With `follow`, clicks a healer
// that turns away each tick, which closes in on it as it walks.
function* feedFrom(h: HealerApi, play: CodePlay, hold: Hold): ScriptSteps {
  const { id, until, follow } = hold;
  yield* letLand(h);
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
      yield* h.send(keepOffDefender(h, h.clicks.feed(action.feed, yield* hearOrGuessPoison(h)), target));
    }
    yield* letLand(h);
  }
}

// Returns the owed healer to feed from the hold. While the hold's healer waits for its first food, the player clicks it
// once its next step is beside them, so the click doesn't pull them off a pinning tile. Others only get clicked while
// they stand beside the player, since a step away can cost the fresh spawn its poison timer. Once it's fed, older owed
// healers in reach go first, e.g. a 48s's last foods before the 54s's.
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

// Whether the older healer, with no more food, outlives the healer pinned by the hold tile. The pinned healer's owed
// foods land a tick apart once the player walks back. If the older one dies first, feeding a wandering healer more
// can't end the wave sooner. Before the last spawn, the deaths decide the spawns instead.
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
