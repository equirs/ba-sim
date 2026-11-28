import type { Command, HealerApi, HealerView, PlayerApi, PoisonFood, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile } from "../core/tile";
import { HEALER_SPAWN } from "../tiles";
import { blocksRunnerOnArrival, penanceStep, stepAsideFromRunners, wouldBlockRunner, type RunnerGuard } from "./moving";
import { crossesDefender, feedReaimTile, feedReaimTiles, keepOffDefender, nearestBeside } from "./phasing";
import { blockingTile } from "./pinning";
import { stepAroundRunners } from "./planning";

/** A wave time in seconds, or a function that returns one each tick (e.g. the next call change). */
export type Deadline = number | (() => number);

interface FoodPlan {
  readonly foods: number;
  readonly deadline: Deadline;
  /** Reads the food to feed each tick, e.g. a guess; the heard call by default. */
  readonly food?: () => PoisonFood;
}

const TICK = 0.6;
const POISON_FOODS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];
// a first food landing this long after a spawn keeps the spawn's poison timing
const FRESH_SPAWN_WINDOW = 2.4;

/** Returns the last click that lands a first food in a spawn's window, e.g. 19.8 for the 18s. */
export function lastFreshSpawnClick(spawnTime: number): number {
  return spawnTime + FRESH_SPAWN_WINDOW - TICK;
}

/**
 * Returns the last time a player can click something else and still land a first food on a healer in its window. It
 * leaves a spare tick, since a click on the tick a pending food lands is lost and a click right after a step waits.
 */
export function leaveForFreshSpawn(h: PlayerApi, healerId: number, spawnTime: number): number {
  const at = h.game.healers.find((healer) => healer.id === healerId)?.position ?? HEALER_SPAWN;
  const runTicks = Math.ceil(Math.max(chebyshev(h.me.position, at) - 1, 0) / 2);
  return lastFreshSpawnClick(spawnTime) - (runTicks + 1) * TICK;
}

/**
 * Returns a time that only moves earlier. A healer walking up to the player would otherwise keep pushing a leave time
 * back until the player is chasing something else.
 */
export function soonest(time: () => number): () => number {
  let earliest = Infinity;
  return () => (earliest = Math.min(earliest, time()));
}

/**
 * Waits until a healer spawns, and notes if it can see the player then.
 *
 * @example
 * ```ts
 * yield* d.walkTo(tile(45, 37));
 * yield* hideFromHealerSpawn(d, 12.0);
 * ```
 */
export function* hideFromHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/**
 * Returns whether a player in the healer spawn's sight, or headed into it, has to leave for the tile now to be out of it
 * by the spawn time, running there.
 *
 * @example
 * ```ts
 * if (spawnHideDue(d, 42.0, tile(42, 31))) {
 *   yield* hideForSpawn(d, 42.0, tile(42, 31));
 * }
 * ```
 */
export function spawnHideDue(p: PlayerApi, spawnTime: number, spot: Tile): boolean {
  const seen = (at: Tile | null) => at !== null && p.game.healerSpawnCanSee(at);
  const ticks = Math.ceil(chebyshev(p.me.position, spot) / 2);
  return (seen(p.me.position) || seen(p.me.destination)) && p.time + TICK * (ticks + 1) >= spawnTime - TICK / 2;
}

/** Walks to the tile, unless already headed there, and waits for the healer spawn. */
export function* hideForSpawn(p: PlayerApi, spawnTime: number, spot: Tile): ScriptSteps {
  if (!sameTile(p.me.destination ?? p.me.position, spot)) {
    yield* p.send(p.clicks.walk(spot));
  }
  yield* p.waitUntilTime(spawnTime);
}

/**
 * Waits until a healer spawns, and notes if it can't see the player then, e.g. to lure it to a cannon.
 *
 * @example
 * ```ts
 * yield* d.walkTo(tile(30, 32));
 * yield* lureHealerSpawn(d, 54.0);
 * yield* d.walkTo(WEST_CANNON);
 * ```
 */
export function* lureHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (!d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`unseen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/** Returns how much of the called food a healer has eaten, or 0 if it isn't in the arena. */
export function foodsEaten(h: PlayerApi, healerId: number): number {
  return h.game.healers.find((healer) => healer.id === healerId)?.foodsEaten ?? 0;
}

export function isLiving(h: PlayerApi, healerId: number): boolean {
  return h.game.healers.some((healer) => healer.id === healerId && !healer.dying);
}

// healers spawn in id order, so a missing id above the spawn count hasn't spawned yet
function hasDied(h: PlayerApi, healerId: number): boolean {
  const living = h.game.healers.filter((healer) => !healer.dying).length;
  return healerId <= h.game.healersKilled + living && !isLiving(h, healerId);
}

// feeds until the foods land or it can't, clicking when `shouldClick` says, and returns how many the healer ate
// feeds until the foods land or it can't, clicking when `shouldClick` says, and returns how many the healer ate. A food
// reader is followed as it changes, while the heard call stops the feeding when it changes (it blanks then)
function* feedWhile(
  h: HealerApi,
  healerId: number,
  { foods, deadline, food: reader }: FoodPlan,
  nextStep: (feed: Command) => ScriptSteps,
): ScriptSteps<number> {
  let food = reader === undefined ? yield* h.hearCall() : reader();
  const start = foodsEaten(h, healerId);
  const landed = () => foodsEaten(h, healerId) - start;
  // half a tick of margin, since times are floats and the deadline falls on a tick
  const open = () => h.time < (typeof deadline === "number" ? deadline : deadline() - TICK / 2);
  const going = () => h.me.count(food) > 0 && !hasDied(h, healerId);
  while (landed() < foods && open()) {
    const now = reader === undefined ? h.heard : reader();
    if (reader !== undefined) {
      food = now!;
    }
    if (now !== food || !going()) {
      break;
    }
    if (!isLiving(h, healerId)) {
      yield* h.wait();
      continue;
    }
    // a click that waits on the current path still checks it each tick, since the path follows a moving healer
    const feed = feedOffDefender(h, healerId, food);
    yield* feed.type === "interact" && !crossesDefender(h) ? nextStep(feed) : h.send(feed);
  }
  return Math.max(landed(), 0);
}

// the feed, or a walk beside the healer that keeps off the defender standing on the trap food
function feedOffDefender(h: HealerApi, healerId: number, food: PoisonFood): Command {
  const healer = h.game.healers.find(({ id }) => id === healerId);
  return keepOffDefender(h, h.clicks.feed(healerId, food), healer);
}

/**
 * Returns a reader of the poison to feed after a call change: the heard call once the defender tells it, and before
 * that a guess at one of the other two, the one the player holds most of first. A guess the penance don't eat (a fed
 * food that left the inventory while none ate) is wrong, which leaves the other. Read it every tick.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { feedAroundRunners, guessPoison } from "ba-sim/strats";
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
 * or the deadline passes, and returns how
 * many it ate. Clicking again closes on a moving healer. The player holds position for a healer that hasn't spawned. A
 * pending food can land on the last healer clicked instead, so this counts what the healer ate, not what left the
 * inventory.
 */
export function feedUpTo(
  h: HealerApi,
  healerId: number,
  foods: number,
  deadline: Deadline = Infinity,
): ScriptSteps<number> {
  return feedWhile(h, healerId, { foods, deadline }, (feed) => h.send(feed));
}

/**
 * Feeds like {@link feedUpTo}, but only clicks again once the last click is done. A path keeps going where the healer was
 * at the click, so a timed click stays on its side of a healer that walks past.
 */
export function feedWithOneClick(
  h: HealerApi,
  healerId: number,
  foods: number,
  deadline: Deadline,
): ScriptSteps<number> {
  let clicked = false;
  return feedWhile(h, healerId, { foods, deadline }, (feed) => {
    const click = !clicked || h.me.idle;
    clicked = true;
    return click ? h.send(feed) : h.wait();
  });
}

/** Where a feed avoids runners, until when it keeps feeding, and the food it feeds if not the heard call. */
export interface RunnerSafeFeed extends RunnerGuard {
  readonly deadline?: Deadline;
  readonly food?: () => PoisonFood;
}

/**
 * Feeds like {@link feedUpTo}, but holds instead of clicking or walking into a guarded runner's way, and steps aside
 * when one is about to walk into the player. A bumped runner takes another path, which can leave it without sight of
 * the food it was heading for.
 */
export function feedAroundRunners(
  h: HealerApi,
  healerId: number,
  foods: number,
  { deadline = Infinity, food, ...guard }: RunnerSafeFeed = {},
): ScriptSteps<number> {
  return feedWhile(h, healerId, { foods, deadline, ...(food === undefined ? {} : { food }) }, (feed) =>
    feedStepAroundRunners(h, healerId, feed, guard),
  );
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
  return wouldBlockRunner(h, [], guard) ? h.send(h.clicks.walk(h.me.position)) : h.wait();
}

function feedIsSafe(h: HealerApi, healerId: number, feed: Command, guard: RunnerGuard): boolean {
  const reaims = guard.timed === true && reaimBlocksRunner(h, healerId, guard);
  const anyReaims = guard.anyReaim === true && anyReaimBlocksRunner(h, healerId, guard);
  return !wouldBlockRunner(h, [feed], guard) && !reaims && !anyReaims;
}

function isWalkTo(command: Command, at: Tile): boolean {
  return command.type === "walk" && sameTile(command.target, at);
}

// a walk around runners to beside the healer, or null to hold
function pathToHealer(h: HealerApi, healerId: number, guard: RunnerGuard): Command | null {
  const healer = h.game.healers.find(({ id }) => id === healerId);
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
 * stands in its way and feeds it once it's stuck beside them, which keeps it from walking off.
 */
export function feedBlocking(
  h: HealerApi,
  healerId: number,
  foods: number,
  { deadline = Infinity, food, ...guard }: RunnerSafeFeed = {},
): ScriptSteps<number> {
  return feedWhile(h, healerId, { foods, deadline, ...(food === undefined ? {} : { food }) }, (feed) => {
    const healer = h.game.healers.find(({ id }) => id === healerId);
    const spot = healer === undefined ? null : blockingSpot(h, healer, guard);
    if (spot === null) {
      return feedStepAroundRunners(h, healerId, feed, guard);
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
 * teammate, else within feeding reach. Never steps into a guarded runner's way.
 */
export function* followHealer(
  h: HealerApi,
  healerId: number,
  done: () => boolean,
  guard: RunnerGuard = {},
): ScriptSteps {
  while (!done()) {
    const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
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
  const healer = h.game.healers.find(({ id }) => id === healerId);
  const reaim = healer === undefined ? null : feedReaimTile(h, healer);
  return reaim !== null && blocksRunnerOnArrival(h, [h.clicks.walk(reaim)], guard);
}

function anyReaimBlocksRunner(h: HealerApi, healerId: number, guard: RunnerGuard): boolean {
  const healer = h.game.healers.find(({ id }) => id === healerId);
  const tiles = healer === undefined ? [] : feedReaimTiles(h, healer);
  return tiles.some((reaim) => wouldBlockRunner(h, [h.clicks.walk(reaim)], guard));
}

/** Feeds like {@link feedAroundRunners}, keeping out of every runner's way. */
export function feedOffRunnerPaths(
  h: HealerApi,
  healerId: number,
  foods: number,
  deadline: Deadline = Infinity,
): ScriptSteps<number> {
  return feedAroundRunners(h, healerId, foods, { deadline });
}

/** Feeds like {@link feedOffRunnerPaths}, but also keeps out of standing runners' steps toward the trap food. */
export function feedWarilyOffRunnerPaths(
  h: HealerApi,
  healerId: number,
  foods: number,
  deadline: Deadline = Infinity,
): ScriptSteps<number> {
  return feedAroundRunners(h, healerId, foods, { deadline, wary: true });
}

/** Feeds whoever is left, while the player holds the heard food. */
export function* killLeftovers(h: HealerApi): ScriptSteps {
  for (;;) {
    const [healer] = h.game.healers.filter((candidate) => !candidate.dying);
    if (healer === undefined || h.me.count(yield* h.hearCall()) === 0) {
      return;
    }
    yield* feedUpTo(h, healer.id, 1, Infinity);
  }
}

/** Destroys all food but the heard kind, which frees slots for a restock. */
export function* destroyOtherFood(h: HealerApi): ScriptSteps {
  const heard = yield* h.hearCall();
  for (const food of POISON_FOODS.filter((kind) => kind !== heard)) {
    // destroying deletes the first food of the kind, so clicks on the last slot keep landing
    const slot = h.me.inventory.lastIndexOf(food);
    if (slot !== -1) {
      yield* h.send(...Array.from({ length: h.me.count(food) }, () => ({ type: "destroy", slot }) as const));
    }
  }
}
