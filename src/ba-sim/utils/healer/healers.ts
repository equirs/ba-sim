import type { Command, HealerApi, HealerView, PlayerApi, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { hearOrGuessPoison, poisonToFeed, POISON_FOODS } from "../calls/unheard-calls";
import { chebyshev, sameTile } from "../../core/tile";
import { foodsEaten, hasDied, isLiving, livingHealer, lookWhereLastSeen } from "../penance/last-seen";
import {
  blocksRunnerOnArrival,
  guardedRunners,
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
import { healerHeading, luredOntoRole } from "../penance/healer-targets";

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

/** Returns whether the deadline has passed, with half a tick of margin. */
export function deadlinePassed(h: PlayerApi, deadline: Deadline): boolean {
  return h.time >= deadlineTime(deadline) - TICK / 2;
}

/**
 * When a feed stops, and which food it uses if not the heard call.
 *
 * @category Feeding
 */
export interface FeedOptions {
  readonly deadline?: Deadline;
  /**
   * Returns the food to feed, read each tick, e.g. from {@link guessPoison} after a call change. Uses the heard call by
   * default.
   */
  readonly food?: () => PoisonFood;
}

// feeds the reader's food until the foods land or it can't anymore, clicking when `shouldClick` allows, and returns how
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
    // keep checking a click that's still walking, since its path follows a moving healer
    const feed = feedOffDefender(h, healerId, food!);
    yield* feed.type === "interact" && !crossesDefender(h) ? nextStep(feed) : h.send(feed);
    yield* letLand(h);
  }
  return Math.max(landed(), 0);
}

// Returns the given reader, or else one for the current call, which gives null once that call changes. If the call
// hasn't been heard yet, it reads the guess until it is.
function* calledFood(h: HealerApi, reader?: () => PoisonFood): ScriptSteps<() => PoisonFood | null> {
  if (reader !== undefined) {
    return reader;
  }
  const food = yield* hearOrGuessPoison(h);
  return h.heard === null ? () => poisonToFeed(h) : () => (h.heard === food ? food : null);
}

// the feed, or a walk beside the healer that avoids the defender standing on the trap food
function feedOffDefender(h: HealerApi, healerId: number, food: PoisonFood): Command {
  const healer = h.game.healer(healerId);
  return keepOffDefender(h, h.clicks.feed(healerId, food), healer);
}

/**
 * Returns a reader of the poison to feed after a call change, which should be read every tick. It's the heard call once
 * the defender tells it. Until then, it guesses one of the other two, starting with the one the player holds most of.
 * If a fed food leaves the inventory but none of the penance ate it, the guess was wrong, which leaves the other.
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
 * Clicks the healer each tick until it eats the foods, it dies, the call changes, the player runs out of the called
 * food or the deadline passes. Returns how many foods it ate. Clicking each tick closes in on a moving healer. If the
 * healer hasn't spawned, the player holds position. A pending food can land on the last healer clicked instead, so this
 * counts what the healer ate rather than what left the inventory.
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
 * Feeds like {@link feedUpTo}, but only clicks again once the last click is done. The path leads to where the healer
 * was when clicked, so a timed click stays on that side of a healer that walks past. While a runner that `guard` covers
 * is alive, this feeds like {@link feedAroundRunners} instead.
 *
 * @category Feeding
 */
export function feedWithOneClick(
  h: HealerApi,
  healerId: number,
  foods: number,
  options: FeedOptions & { readonly guard?: RunnerGuard | undefined } = {},
): ScriptSteps<number> {
  const { guard } = options;
  let clicked = false;
  return feedWhile(h, healerId, { ...options, foods }, (feed) => {
    if (guard !== undefined && guardedRunners(h, guard).length > 0) {
      return feedStepAroundRunners(h, healerId, feed, guard);
    }
    const click = !clicked || h.me.idle;
    clicked = true;
    return click ? h.send(feed) : h.wait();
  });
}

/**
 * How a feed avoids runners, when it stops and which food it uses.
 *
 * @category Feeding
 */
export interface RunnerSafeFeed extends RunnerGuard, FeedOptions {}

/**
 * Feeds like {@link feedUpTo}, but waits instead of clicking or walking into a guarded runner's path, and steps aside
 * when one is about to walk into the player. A bumped runner takes another path, which can put the food it was heading
 * for out of its sight.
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

/** Returns whether {@link feedAroundRunners} would hold off on feeding the healer this tick, or step aside instead. */
export function feedHeldByRunners(h: HealerApi, healerId: number, food: PoisonFood, guard: RunnerGuard = {}): boolean {
  const feed = [h.clicks.feed(healerId, food)];
  return stepAsideFromRunners(h, feed, guard) !== null || !feedIsSafe(h, healerId, feed[0]!, guard);
}

function feedStepAroundRunners(h: HealerApi, healerId: number, feed: Command, guard: RunnerGuard): ScriptSteps {
  const aside = stepAsideFromRunners(h, [feed], guard);
  // standing still loses a healer that's walking off, so a path around the runners is better than staying on the
  // player's own tile
  const holds = aside === null ? !feedIsSafe(h, healerId, feed, guard) : isWalkTo(aside, h.me.position);
  const around = holds && guard.plan === true ? pathToHealer(h, healerId, guard) : null;
  if (around !== null || aside !== null) {
    return h.send((around ?? aside)!);
  }
  if (!holds) {
    return h.send(feed);
  }
  // an earlier feed click still re-aims at the moving healer, which the path preview doesn't show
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

// a walk around runners to a tile beside the healer, or null to wait
function pathToHealer(h: HealerApi, healerId: number, guard: RunnerGuard): Command | null {
  const healer = h.game.healer(healerId);
  if (healer === undefined || chebyshev(healer.position, h.me.position) <= 1) {
    return null;
  }
  const ahead = healerSteps(h, healer);
  // healers move before players, so the player lands after the healer's step on that tick
  const accepts = (at: Tile, landing: number) => chebyshev(at, ahead[Math.min(landing + 1, ahead.length - 1)]!) <= 1;
  return stepAroundRunners(h, { aim: nearestBeside(h, ahead[1]!), accepts }, guard);
}

// how many of the healer's steps to look ahead for a path to it
const HEALER_LOOKAHEAD = 13;

// the healer's tile now and after each step toward its destination, which can change if it's roaming
function healerSteps(h: HealerApi, healer: HealerView): Tile[] {
  const tiles = [healer.position];
  const heading = healerHeading(h, healer);
  for (let i = 0; i < HEALER_LOOKAHEAD; i++) {
    tiles.push(penanceStep(h, tiles.at(-1)!, heading));
  }
  return tiles;
}

/**
 * Feeds like {@link feedAroundRunners}, but first blocks a healer that's heading for a teammate, e.g. the defender. The
 * player feeds it once it's stuck beside them, so it can't walk off.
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
      return h.startWalking(spot);
    }
    // feeding a healer that isn't stuck beside the player yet would pull the player off the block
    return isBesideStraight(h.me.position, healer!.position) ? h.send(feed) : h.wait();
  });
}

/**
 * Stays near the healer until `done`, e.g. to feed it in the next call. Blocks its way while it heads for a teammate,
 * and otherwise stays within feeding reach. Never steps into a guarded runner's path.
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

// a tile in the healer's way to the defender, else beside it once it's out of reach
function followTile(h: HealerApi, healer: HealerView, guard: RunnerGuard): Tile | null {
  const spot = blockingSpot(h, healer, guard);
  if (spot !== null || chebyshev(healer.position, h.me.position) <= FOLLOW_REACH) {
    return spot;
  }
  return nearestBeside(h, healer.position);
}

// how far away the player lets a followed healer get
const FOLLOW_REACH = 2;

// a tile off guarded runners' paths that blocks a healer heading for a teammate, or null if it's heading elsewhere
function blockingSpot(h: HealerApi, healer: HealerView, feedGuard: RunnerGuard): Tile | null {
  const guard: RunnerGuard = { ...feedGuard, keepOff: () => "holding" };
  if (!luredOntoRole(h, healer, "defender")) {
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

// a feed on a healer that steps away re-aims beside its next tile, which the feed's preview doesn't show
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
    const held = h.me.count(food);
    if (held > 0) {
      yield* h.send(...h.clicks.destroy(held, food), ...h.clicks.again());
    }
  }
}
