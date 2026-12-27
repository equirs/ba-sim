import type { Command, HealerApi, HealerView, PlayerApi, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { hearOrGuessPoison, poisonToFeed, POISON_FOODS } from "../calls/unheard-calls";
import { chebyshev, sameTile } from "../../core/tile";
import { foodsEaten, hasDied, isLiving, livingHealer, lookWhereLastSeen } from "../penance/last-seen";
import {
  blocksRunnerOnArrival,
  penanceStep,
  stepAsideFromRunners,
  wouldBlockRunner,
  type RunnerGuard,
} from "../movement/moving";
import { crossesDefender, feedReaimTile, feedReaimTiles, keepOffDefender, nearestBeside } from "../movement/phasing";
import { letLand } from "../movement/landing";
import { blockingTile } from "../movement/pinning";
import { stepAroundRunners } from "../movement/planning";
import { TICK } from "../../core/time";

export { distanceTo, foodsEaten, hasDied, isLiving, livingHealer } from "../penance/last-seen";

/**
 * A wave time in seconds, or a function that returns one each tick (e.g. the next call change).
 *
 * @category Feeding
 */
export type Deadline = number | (() => number);

/** Returns the deadline's time in seconds. */
export function deadlineTime(deadline: Deadline): number {
  return typeof deadline === "number" ? deadline : deadline();
}

/** Returns whether the deadline passed, with half a tick of margin. */
export function deadlinePassed(h: PlayerApi, deadline: Deadline): boolean {
  return h.time >= deadlineTime(deadline) - TICK / 2;
}

/**
 * When a feed stops, and the food it feeds if not the heard call.
 *
 * @category Feeding
 */
export interface FeedOptions {
  readonly deadline?: Deadline;
  /** Reads the food to feed each tick, e.g. `guessPoison`'s guess after a call change; the heard call by default. */
  readonly food?: () => PoisonFood;
}

// feeds the food the reader gives until the foods land or it can't, clicking when `shouldClick` says, and returns how
// many the healer ate
function* feedWhile(
  h: HealerApi,
  healerId: number,
  { foods, deadline = Infinity, food: reader }: FeedOptions & { readonly foods: number },
  nextStep: (feed: Command) => ScriptSteps,
): ScriptSteps<number> {
  const read = yield* calledFood(h, reader);
  const start = foodsEaten(h, healerId);
  const landed = () => foodsEaten(h, healerId) - start;
  const canFeed = (food: PoisonFood | null) => food !== null && h.me.count(food) > 0;
  yield* letLand(h);
  while (landed() < foods && !deadlinePassed(h, deadline)) {
    const food = read();
    if (!canFeed(food) || hasDied(h, healerId)) {
      break;
    }
    if (!isLiving(h, healerId)) {
      yield* lookWhereLastSeen(h, healerId);
      continue;
    }
    // a click that waits on the current path still checks it each tick, since the path follows a moving healer
    const feed = feedOffDefender(h, healerId, food!);
    yield* feed.type === "interact" && !crossesDefender(h) ? nextStep(feed) : h.send(feed);
    yield* letLand(h);
  }
  return Math.max(landed(), 0);
}

// Returns the reader given, or else one of the food called now, which gives null once that call changes. While the call is unheard, it reads
// the guess instead, then the call once it's heard.
function* calledFood(h: HealerApi, reader?: () => PoisonFood): ScriptSteps<() => PoisonFood | null> {
  if (reader !== undefined) {
    return reader;
  }
  const food = yield* hearOrGuessPoison(h);
  return h.heard === null ? () => poisonToFeed(h) : () => (h.heard === food ? food : null);
}

// the feed, or a walk beside the healer that keeps off the defender standing on the trap food
function feedOffDefender(h: HealerApi, healerId: number, food: PoisonFood): Command {
  const healer = h.game.healer(healerId);
  return keepOffDefender(h, h.clicks.feed(healerId, food), healer);
}

/**
 * Returns a reader of the poison to feed after a call change. It's the heard call once the defender tells it. Before
 * that it's a guess at one of the other two, starting with the one the player holds most of. A guess the penance don't
 * eat (a fed food that left the inventory while none ate) is wrong, which leaves the other. Read it every tick.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { feedAroundRunners } from "ba-sim/utils/healer";
 * import { guessPoison } from "ba-sim/utils/calls";
 *
 * export default healerScript({
 *   id: "guess",
 *   name: "Guess",
 *   role: "healer",
 *   waves: [3],
 *   *run(h) {
 *     yield* h.stockPoison();
 *     const firstCall = yield* h.hearCall();
 *     // the heard call blanks at the call change
 *     yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
 *     yield* feedAroundRunners(h, 3, 2, { food: guessPoison(h, firstCall) });
 *   },
 * });
 * ```
 *
 * @category Guessing calls
 */
export function guessPoison(h: HealerApi, previous: PoisonFood): () => PoisonFood {
  const [first, second] = POISON_FOODS.filter((food) => food !== previous).sort(
    (a, b) => h.me.count(b) - h.me.count(a),
  );
  let guess = first!;
  let held = h.me.count(guess);
  let eaten = totalEaten(h);
  return () => {
    const heard = h.heard;
    if (heard !== null) {
      return heard;
    }
    const [nowHeld, nowEaten] = [h.me.count(guess), totalEaten(h)];
    if (nowHeld < held && nowEaten === eaten) {
      guess = guess === first ? second! : first!;
    }
    [held, eaten] = [h.me.count(guess), nowEaten];
    return guess;
  };
}

function totalEaten(h: PlayerApi): number {
  return h.game.healers.reduce((sum, healer) => sum + healer.foodsEaten, 0);
}

/**
 * Clicks the healer each tick until it eats the foods, it dies, the call changes, the player runs out of the called food
 * or the deadline passes, and returns how many it ate. Clicking again closes on a moving healer. The player holds
 * position for a healer that hasn't spawned. A pending food can land on the last healer clicked instead, so this counts
 * what the healer ate, not what left the inventory.
 *
 * @category Feeding
 */
export function feedUpTo(
  h: HealerApi,
  healerId: number,
  foods: number,
  options: FeedOptions = {},
): ScriptSteps<number> {
  return feedWhile(h, healerId, { ...options, foods }, (feed) => h.send(feed));
}

/**
 * Feeds like {@link feedUpTo}, but only clicks again once the last click is done. A path keeps going where the healer was
 * at the click, so a timed click stays on its side of a healer that walks past.
 *
 * @category Feeding
 */
export function feedWithOneClick(
  h: HealerApi,
  healerId: number,
  foods: number,
  options: FeedOptions = {},
): ScriptSteps<number> {
  let clicked = false;
  return feedWhile(h, healerId, { ...options, foods }, (feed) => {
    const click = !clicked || h.me.idle;
    clicked = true;
    return click ? h.send(feed) : h.wait();
  });
}

/**
 * Where a feed avoids runners, with when it stops and the food it feeds.
 *
 * @category Feeding
 */
export interface RunnerSafeFeed extends RunnerGuard, FeedOptions {}

/**
 * Feeds like {@link feedUpTo}, but holds instead of clicking or walking into a guarded runner's way, and steps aside
 * when one is about to walk into the player. A bumped runner takes another path, which can leave it without sight of
 * the food it was heading for.
 *
 * @category Feeding
 */
export function feedAroundRunners(
  h: HealerApi,
  healerId: number,
  foods: number,
  options: RunnerSafeFeed = {},
): ScriptSteps<number> {
  return feedWhile(h, healerId, { ...options, foods }, (feed) => feedStepAroundRunners(h, healerId, feed, options));
}

/** Returns whether {@link feedAroundRunners} would hold its feed on the healer this tick, or step aside instead. */
export function feedHeldByRunners(h: HealerApi, healerId: number, food: PoisonFood, guard: RunnerGuard = {}): boolean {
  const feed = [h.clicks.feed(healerId, food)];
  return stepAsideFromRunners(h, feed, guard) !== null || !feedIsSafe(h, healerId, feed[0]!, guard);
}

function feedStepAroundRunners(h: HealerApi, healerId: number, feed: Command, guard: RunnerGuard): ScriptSteps {
  const aside = stepAsideFromRunners(h, [feed], guard);
  // standing still while the healer walks off loses it, so a path around the runners wins over stepping onto the
  // player's own tile
  const holds = aside === null ? !feedIsSafe(h, healerId, feed, guard) : isWalkTo(aside, h.me.position);
  const around = holds && guard.plan === true ? pathToHealer(h, healerId, guard) : null;
  if (around !== null || aside !== null) {
    return h.send((around ?? aside)!);
  }
  if (!holds) {
    return h.send(feed);
  }
  // an earlier feed click still re-aims at the moving healer, which the path's preview misses
  const stops = wouldBlockRunner(h, [], guard) || (!h.me.idle && reaimsIntoRunner(h, healerId, guard));
  return stops ? h.send(h.clicks.walk(h.me.position)) : h.wait();
}

function feedIsSafe(h: HealerApi, healerId: number, feed: Command, guard: RunnerGuard): boolean {
  return !wouldBlockRunner(h, [feed], guard) && !reaimsIntoRunner(h, healerId, guard);
}

// whether the guard's re-aim checks hold a feed on the healer
function reaimsIntoRunner(h: HealerApi, healerId: number, guard: RunnerGuard): boolean {
  const reaims = guard.timed === true && reaimBlocksRunner(h, healerId, guard);
  return reaims || (guard.anyReaim === true && anyReaimBlocksRunner(h, healerId, guard));
}

function isWalkTo(command: Command, at: Tile): boolean {
  return command.type === "walk" && sameTile(command.target, at);
}

// a walk around runners to beside the healer, or null to hold
function pathToHealer(h: HealerApi, healerId: number, guard: RunnerGuard): Command | null {
  const healer = h.game.healer(healerId);
  if (healer === undefined || chebyshev(healer.position, h.me.position) <= 1) {
    return null;
  }
  const ahead = healerSteps(h, healer);
  // healers step before players, so a landing meets the healer after its step that tick
  const accepts = (at: Tile, landing: number) => chebyshev(at, ahead[Math.min(landing + 1, ahead.length - 1)]!) <= 1;
  return stepAroundRunners(h, { aim: nearestBeside(h, ahead[1]!), accepts }, guard);
}

// how many of a healer's steps a path to it looks ahead
const HEALER_LOOKAHEAD = 13;

// the healer's tile now and after each of its coming steps toward its destination, which a roaming healer may change
function healerSteps(h: HealerApi, healer: HealerView): Tile[] {
  const tiles = [healer.position];
  for (let i = 0; i < HEALER_LOOKAHEAD; i++) {
    tiles.push(penanceStep(h, tiles.at(-1)!, healer.destination));
  }
  return tiles;
}

/**
 * Feeds like {@link feedAroundRunners}, but while the healer heads for a teammate (e.g. the defender), the player first
 * blocks its way. They feed it once it's stuck beside them, so it can't walk off.
 *
 * @category Feeding
 */
export function feedBlocking(
  h: HealerApi,
  healerId: number,
  foods: number,
  options: RunnerSafeFeed = {},
): ScriptSteps<number> {
  return feedWhile(h, healerId, { ...options, foods }, (feed) => {
    const healer = h.game.healer(healerId);
    const spot = healer === undefined ? null : blockingSpot(h, healer, options);
    if (spot === null) {
      return feedStepAroundRunners(h, healerId, feed, options);
    }
    if (!sameTile(spot, h.me.position)) {
      return h.send(h.clicks.walk(spot));
    }
    // a feed on a healer not yet stuck beside the player would walk off the block
    return isBesideStraight(h.me.position, healer!.position) ? h.send(feed) : h.wait();
  });
}

/**
 * Keeps near the healer until the condition holds, e.g. to feed it in the next call: in its way while it heads for a
 * teammate, else within feeding reach. Never steps into a optionsed runner's way.
 *
 * @category Feeding
 */
export function* followHealer(
  h: HealerApi,
  healerId: number,
  done: () => boolean,
  guard: RunnerGuard = {},
): ScriptSteps {
  while (!done()) {
    const healer = livingHealer(h, healerId);
    if (healer === undefined) {
      return;
    }
    const aside = stepAsideFromRunners(h, [], guard);
    const to = followTile(h, healer, guard);
    const walk = to === null || sameTile(to, h.me.position) ? null : h.clicks.walk(to);
    if (aside !== null) {
      yield* h.send(aside);
    } else if (walk !== null && !blocksRunnerOnArrival(h, [walk], guard)) {
      yield* h.send(walk);
    } else {
      const around = walk !== null && guard.plan === true ? stepAroundRunners(h, { aim: to! }, guard) : null;
      yield* around === null ? h.wait() : h.send(around);
    }
  }
}

// in the healer's way to the defender, else beside it once it gets out of reach
function followTile(h: HealerApi, healer: HealerView, guard: RunnerGuard): Tile | null {
  const spot = blockingSpot(h, healer, guard);
  if (spot !== null || chebyshev(healer.position, h.me.position) <= FOLLOW_REACH) {
    return spot;
  }
  return nearestBeside(h, healer.position);
}

// how far from a followed healer the player lets it get
const FOLLOW_REACH = 2;

// the tile that blocks a healer heading for a teammate, off guarded runners' ways, or null when it heads elsewhere
function blockingSpot(h: HealerApi, healer: HealerView, feedGuard: RunnerGuard): Tile | null {
  const guard: RunnerGuard = { ...feedGuard, keepOff: () => "holding" };
  const { target } = healer;
  const defenders = h.game.players("defender");
  if (target?.kind !== "player" || !defenders.some(({ position }) => sameTile(position, target.position))) {
    return null;
  }
  const clear = (at: Tile) =>
    sameTile(at, h.me.position)
      ? !wouldBlockRunner(h, [], guard)
      : !blocksRunnerOnArrival(h, [h.clicks.walk(at)], guard);
  return blockingTile(h, healer, clear);
}

function isBesideStraight(a: Tile, b: Tile): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

// a feed on a healer that steps away re-aims beside its next tile, which the feed's preview misses
function reaimBlocksRunner(h: HealerApi, healerId: number, guard: RunnerGuard): boolean {
  const healer = h.game.healer(healerId);
  const reaim = healer === undefined ? null : feedReaimTile(h, healer);
  return reaim !== null && blocksRunnerOnArrival(h, [h.clicks.walk(reaim)], guard);
}

function anyReaimBlocksRunner(h: HealerApi, healerId: number, guard: RunnerGuard): boolean {
  const healer = h.game.healer(healerId);
  const tiles = healer === undefined ? [] : feedReaimTiles(h, healer);
  return tiles.some((reaim) => wouldBlockRunner(h, [h.clicks.walk(reaim)], guard));
}

/**
 * Destroys all food but the heard kind, which frees slots for a restock.
 *
 * @category Stocking
 */
export function* destroyOtherFood(h: HealerApi): ScriptSteps {
  const heard = yield* h.hearCall();
  for (const food of POISON_FOODS.filter((kind) => kind !== heard)) {
    // destroying deletes the first food of the kind, so clicks on the last slot keep landing
    const slot = h.me.inventory.lastIndexOf(food);
    if (slot !== -1) {
      const destroys = Array.from({ length: h.me.count(food) }, () => ({ type: "destroy", slot }) as const);
      yield* h.send(...destroys, ...h.clicks.again());
    }
  }
}
