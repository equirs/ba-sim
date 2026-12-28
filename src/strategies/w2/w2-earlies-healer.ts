import { healerScript, tile, type HealerApi, type HealerView, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, TICK, waveTick, stopWhen } from "ba-sim/utils/basics";
import { waitForChattedEgg } from "ba-sim/utils/calls";
import { callForceOnRunnerHeal, feedAroundRunners, feedUpTo, landAtOrAfter } from "ba-sim/utils/healer";
import { walkOffRunnerPaths, type KeepOff, type RunnerGuard } from "ba-sim/utils/movement";
import { livingHealer, outlivesPoison, likelyTarget, expectFood } from "ba-sim/utils/penance";
import { RUNNER_SPAWN } from "ba-sim/tiles";
import { POISON_INTERVAL_TICKS } from "ba-sim/mechanics";
import { W2_EARLIES_FOODS } from "ba-sim/presets";
// which runners (by index) are safe to bump: always, or only while feeding the 18s
type Bump = "always" | "feeding the 18s";

/** 2-2-4, don't bump runners. g2 goes for 30s healer deaths with specific spacing */
export default healerScript({
  id: "w2-earlies-healer",
  name: "Earlies healer",
  role: "healer",
  waves: [2],
  formats: ["DuoAtt"],
  codes: [{ text: "W2\n2 2 4", end: 36.0, swaps: [{ text: "W2\n2(14) 2(15) 4", firstEgg: "green-egg" }] }],
  *run(h) {
    expectFood(h, W2_EARLIES_FOODS);
    h.keepCalling();
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(2.4);
    yield* h.startWalking(tile(46, 36));
    yield* h.waitUntilTime(6.6);
    const egg = yield* waitForChattedEgg(h);
    yield* callForceOnRunnerHeal(h, egg === "green-egg" ? greenCode(h) : twoTwoFour(h));
  },
});

// 24s runner's first move time
const FIRST_MOVEMENT = 27.0;
const EIGHTEEN_SPAWN = 18.0;

const EAST_OF_RUNNER_SPAWN = tile(RUNNER_SPAWN.x + 1, RUNNER_SPAWN.y);
// for g2, path here after poisoning the 6s to pull the 12s to the north meet spot
const GREEN_TWELVE_WAYPOINT = tile(37, 45);
// for g2, meets 12s at north wall out of runner paths
const NORTH_WALL = tile(39, 46);
const NEAR_CAVE = tile(37, 46);
const SIX_SECOND = 1;
const TWELVE_SECOND = 2;
const TWELVE_RP = 15.0;
const EIGHTEEN_SECOND = 3;

// 2(14.4)-2(15)-4. After 6s's first food, feeds from the north wall spot,
// leaves the 18s in time to block the 24s runner's east movement.
function* greenCode(h: HealerApi): ScriptSteps {
  yield* h.startWalking(tile(42, 42));
  yield* h.waitUntilTime(9.0);
  yield* feedUpTo(h, 1, 1);
  yield* h.startWalking(GREEN_TWELVE_WAYPOINT);
  yield* h.waitUntilTime(12.0);
  yield* h.startWalking(NORTH_WALL);
  // the 12s follows the defender west from 15.0, so both its foods go first
  yield* waitForHealer(h, TWELVE_SECOND, 13.8);
  let twelveFed = yield* feedAroundRunners(h, TWELVE_SECOND, 1, { ...runnerGuard(false), deadline: TWELVE_RP });
  // its second food rps it on or after its 15.0 poison hit, so it dies by 30.0
  yield* landAtOrAfter(h, TWELVE_RP);
  twelveFed += yield* feedAroundRunners(h, TWELVE_SECOND, 2 - twelveFed, {
    ...runnerGuard(false),
    deadline: TWELVE_RP + TICK,
  });
  // the 18s must eat early to die by 36.0, so the player is back in the pocket by its spawn
  const backForEighteen = () => leaveFor(h, NORTH_WALL, EIGHTEEN_SPAWN);
  yield* walkOffRunnerPaths(h, NEAR_CAVE, 3, runnerGuard(false));
  yield* waitForHealer(h, SIX_SECOND, 16.8);
  const sixSecondFed = yield* feedAroundRunners(h, SIX_SECOND, 1, {
    ...runnerGuard(false),
    deadline: whileNeeded(h, SIX_SECOND, backForEighteen),
  });
  if (twelveFed < 2) {
    yield* feedAroundRunners(h, TWELVE_SECOND, 2 - twelveFed, { ...runnerGuard(false), deadline: backForEighteen });
  }
  // Close to the block after the 2-2 even when late, so the 18s comes to the player there. An 18s fed away from the
  // block can roam too far by the time the player stands on it.
  const eighteenBeside = () =>
    h.game.healers.some(
      ({ id, dying, position }) => id === EIGHTEEN_SECOND && !dying && chebyshev(position, h.me.position) <= 1,
    );
  yield* stopWhen(eighteenBeside, walkOffRunnerPaths(h, NORTH_WALL, undefined, runnerGuard(false)));
  yield* h.waitUntilTime(18.0);
  const eaten = yield* feedAroundRunners(h, EIGHTEEN_SECOND, 4, {
    ...runnerGuard(true, true),
    deadline: () => leaveForBlock(h),
  });
  yield* h.walkTo(EAST_OF_RUNNER_SPAWN);
  yield* h.waitUntilTime(FIRST_MOVEMENT);
  // a blocked runner keeps heading east until its movement ends
  const blocked = h.game.runners.at(-1)?.id;
  const headingEast = () => {
    const runner = blocked === undefined ? undefined : h.game.runner(blocked);
    return (
      runner !== undefined &&
      !runner.dying &&
      runner.destination !== null &&
      runner.destination.x > EAST_OF_RUNNER_SPAWN.x
    );
  };
  yield* h.waitUntil(() => !headingEast());
  // the rest of the 18s's 4 and the 6s's 2, only while they still need them
  yield* feedUpTo(h, EIGHTEEN_SECOND, 4 - eaten, { deadline: whileNeeded(h, EIGHTEEN_SECOND, Infinity) });
  yield* feedUpTo(h, SIX_SECOND, 1 - sixSecondFed, { deadline: whileNeeded(h, SIX_SECOND, Infinity) });
  yield* spareFoods(h);
}

// g2: wait for healers to close in on you to avoid runner bumps
const SAFE_REACH = 2;

// waits until the healer comes within reach, or the time
function* waitForHealer(h: HealerApi, healerId: number, by: number): ScriptSteps {
  const near = () => {
    const healer = livingHealer(h, healerId);
    return healer === undefined || chebyshev(healer.position, h.me.position) <= SAFE_REACH;
  };
  yield* h.waitUntil(() => near() || h.time >= by - TICK / 2);
}

// last runner dies from eggs, don't need to avoid bumping
const BUMPABLE: Readonly<Record<number, Bump>> = { 2: "feeding the 18s", 3: "always" };
// first runner has to die by 24s so don't block its vertical moves. second runner needs to be east enough to retarget
// trap food after first runner eats
const KEEP_OFF: Readonly<Record<number, KeepOff>> = { 1: "holding", 2: "side" };

function runnerGuard(wary: boolean, eighteen = false): RunnerGuard {
  const bumps = (bump: Bump | undefined) => bump === "always" || (eighteen && bump === "feeding the 18s");
  return { wary, ignore: ({ id }) => bumps(BUMPABLE[id]), keepOff: ({ id }) => KEEP_OFF[id] ?? "every" };
}

// the last click on a healer that still runs the player to the tile by the time. A spare tick covers the click
// carrying the player 2 tiles further away.
function leaveFor(h: HealerApi, to: Tile, by: number): number {
  return by - (Math.ceil(chebyshev(to, h.me.position) / 2) + 1) * TICK;
}

// a deadline that passes at once while the healer needs no food
function whileNeeded(h: HealerApi, healerId: number, by: number | (() => number)): () => number {
  return () => (needsFood(h, healerId) ? (typeof by === "number" ? by : by()) : -Infinity);
}

// subtracting one poison splat as health bar reading may be off
const NO_HEALING_BY = waveTick(30.0) - POISON_INTERVAL_TICKS;
// if healers are out of range of runners, they can die later than 30 but before wave end at 36
const END_BY = waveTick(36.0) - 1 - POISON_INTERVAL_TICKS;

// Whether the healer needs another food: poison alone won't kill it by the end check, or it stays near the runners past
// 30.0, where it may heal them. A worst case healer far from every runner can't.
function needsFood(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  if (healer === undefined) {
    return false;
  }
  const tick = h.game.tick;
  return (
    outlivesPoison(healer, tick, END_BY) || (outlivesPoison(healer, tick, NO_HEALING_BY) && !farFromRunners(h, healer))
  );
}

// a healer this far from every runner can't target one, since healers only see runners within 5
const FAR_FROM_RUNNERS = 8;

function farFromRunners(h: HealerApi, healer: HealerView): boolean {
  return (
    likelyTarget(h, healer)?.kind !== "runner" &&
    h.game.runners.every(({ dying, position }) => dying || chebyshev(position, healer.position) > FAR_FROM_RUNNERS)
  );
}

// the last click on a healer that still reaches the block the tick before the 24s runner's first movement, since
// runners move before players
function leaveForBlock(h: HealerApi): number {
  return leaveFor(h, EAST_OF_RUNNER_SPAWN, FIRST_MOVEMENT - 2 * TICK);
}

// g2: healers should die by 30 since they can heal greened runners
const NO_SPARE_AFTER = 30.0;

// Feeds a spare food to each healer still by the runners that would live past 30.0, nearest first, since it may heal a
// runner hit by a green
function* spareFoods(h: HealerApi): ScriptSteps {
  const needing = () =>
    h.game.healers
      .filter(({ id }) => needsFood(h, id))
      .sort((a, b) => chebyshev(a.position, h.me.position) - chebyshev(b.position, h.me.position));
  while (h.time < NO_SPARE_AFTER && h.me.count(h.heard!) > 0 && needing().length > 0) {
    const { id } = needing()[0]!;
    yield* feedUpTo(h, id, 1, { deadline: whileNeeded(h, id, NO_SPARE_AFTER) });
  }
}

// 2-2-4, then out of the runners' way
function* twoTwoFour(h: HealerApi): ScriptSteps {
  yield* h.startWalking(tile(43, 43));
  yield* h.waitUntilTime(9.0);
  yield* feedUpTo(h, 1, 2);
  yield* h.startWalking(tile(42, 44));
  yield* h.waitUntilTime(12.0);
  yield* feedUpTo(h, 2, 2);
  yield* h.waitUntilTime(18.0);
  yield* feedUpTo(h, 3, 4);
  yield* h.walkTo(tile(44, 45));
}
