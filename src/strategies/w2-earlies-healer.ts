import { chebyshev, healerScript, tile, type HealerApi, type HealerView, type ScriptSteps } from "ba-sim";
import {
  feedAroundRunners,
  feedUpTo,
  outlivesPoison,
  stopWhen,
  waitForChattedEgg,
  walkOffRunnerPaths,
  type RunnerGuard,
} from "ba-sim/strats";
import { RUNNER_SPAWN } from "ba-sim/tiles";

const EAST_OF_RUNNER_SPAWN = tile(RUNNER_SPAWN.x + 1, RUNNER_SPAWN.y);
// near the runner cave, where the 18s comes to the player and the block is a step away
const NEAR_CAVE = tile(37, 46);
const SIX_SECOND = 1;
const EIGHTEEN_SECOND = 3;
// The healers should die by 30.0, before they can heal runners hit by greens, and must die by the 36.0 end check.
// Ticks of the last deaths that make each, with a poison hit to spare, since a health bar reads low.
const POISON_INTERVAL = 5;
const NO_HEALING_BY = Math.round(30.0 / 0.6) - POISON_INTERVAL;
const END_BY = Math.round(36.0 / 0.6) - 1 - POISON_INTERVAL;
// Runners whose way the healer player may walk into, by spawn order: always, or only while feeding the 18s. The 24s
// runner's way doesn't matter once the block stops its first move east (user).
type Bump = "always" | "feeding the 18s";
const BUMPABLE: Readonly<Record<number, Bump>> = { 2: "feeding the 18s", 3: "always" };

function runnerGuard(wary: boolean, eighteen = false): RunnerGuard {
  const bumps = (bump: Bump | undefined) => bump === "always" || (eighteen && bump === "feeding the 18s");
  return { wary, ignore: ({ id }) => bumps(BUMPABLE[id]) };
}

// a healer this far from every runner can't target one, since healers only see runners within 5
const FAR_FROM_RUNNERS = 8;
// the 24s runner's first movement
const FIRST_MOVEMENT = 27.0;
const TICK = 0.6;

// the last click on a healer that still reaches the block the tick before the 24s runner's first movement, since
// runners move before players. A spare tick covers the click carrying the player 2 tiles further away.
function leaveForBlock(h: HealerApi): number {
  const { x, y } = h.me.position;
  const distance = Math.max(Math.abs(EAST_OF_RUNNER_SPAWN.x - x), Math.abs(EAST_OF_RUNNER_SPAWN.y - y));
  return FIRST_MOVEMENT - 2 * TICK - (Math.ceil(distance / 2) + 1) * TICK;
}

// 2-2-4, then out of the runners' way
function* twoTwoFour(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(tile(43, 43)));
  yield* h.waitUntilTime(9.0);
  yield* feedUpTo(h, 1, 2);
  yield* h.send(h.clicks.walk(tile(42, 44)));
  yield* h.waitUntilTime(12.0);
  yield* feedUpTo(h, 2, 2);
  yield* h.waitUntilTime(18.0);
  yield* feedUpTo(h, 3, 4);
  yield* h.walkTo(tile(44, 45));
}

function livingHealer(h: HealerApi, healerId: number): HealerView | undefined {
  return h.game.healers.find(({ id, dying }) => id === healerId && !dying);
}

function farFromRunners(h: HealerApi, healer: HealerView): boolean {
  return (
    healer.target?.kind !== "runner" &&
    h.game.runners.every(({ dying, position }) => dying || chebyshev(position, healer.position) > FAR_FROM_RUNNERS)
  );
}

// Whether the healer needs another food: poison alone won't kill it by the end check, or it stays near the runners
// past 30.0, where it may heal them. A worst case healer far from every runner can't (user).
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

// a deadline that passes at once while the healer needs no food
function whileNeeded(h: HealerApi, healerId: number, by: number | (() => number)): () => number {
  return () => (needsFood(h, healerId) ? (typeof by === "number" ? by : by()) : -Infinity);
}

// 2(14.4)-2(15)-4, so the healers die by 30.0 and can't heal runners hit by greens. Waits near the runner cave for the
// 18s, and leaves it in time to block the 24s runner's east movement. Feeds off runner paths, since a bumped runner can
// lose sight of the trap food.
function* greenCode(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(tile(42, 42)));
  yield* h.waitUntilTime(9.0);
  yield* feedUpTo(h, 1, 1);
  yield* h.send(h.clicks.walk(tile(40, 42)));
  yield* h.waitUntilTime(12.0);
  yield* feedAroundRunners(h, 2, 1, runnerGuard(false));
  yield* h.waitUntilTime(14.4);
  // the 12s follows the defender west from 15.0, so it can't wait for a 6s that wanders
  const sixBy = (by: number) => ({ ...runnerGuard(false), deadline: whileNeeded(h, SIX_SECOND, by) });
  let sixSecondFed = yield* feedAroundRunners(h, SIX_SECOND, 1, sixBy(15.0));
  yield* feedAroundRunners(h, 2, 1, runnerGuard(false));
  if (sixSecondFed === 0) {
    sixSecondFed = yield* feedAroundRunners(h, SIX_SECOND, 1, sixBy(18.0));
  }
  // Close to the block after the 2-2 even when late, so the 18s comes to the player there. An 18s fed away from the
  // block can roam too far by the time the player stands on it (user).
  const eighteenBeside = () =>
    h.game.healers.some(
      ({ id, dying, position }) => id === EIGHTEEN_SECOND && !dying && chebyshev(position, h.me.position) <= 1,
    );
  yield* stopWhen(eighteenBeside, walkOffRunnerPaths(h, NEAR_CAVE, undefined, runnerGuard(false)));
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
    return runner !== undefined && !runner.dying && runner.destination.x > EAST_OF_RUNNER_SPAWN.x;
  };
  yield* h.waitUntil(() => !headingEast());
  // the rest of the 18s's 4 and the 6s's 2, only while they still need them
  yield* feedUpTo(h, EIGHTEEN_SECOND, 4 - eaten, whileNeeded(h, EIGHTEEN_SECOND, Infinity));
  yield* feedUpTo(h, SIX_SECOND, 1 - sixSecondFed, whileNeeded(h, SIX_SECOND, Infinity));
}

/** Feeds 2-2-4 and keeps out of the runners' way. On a green call, finishes the first two later and blocks the 24s runner. */
export default healerScript({
  id: "w2-earlies-healer",
  name: "W2 earlies healer",
  role: "healer",
  waves: [2],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(2.4);
    yield* h.send(h.clicks.walk(tile(46, 36)));
    yield* h.waitUntilTime(6.6);
    yield* (yield* waitForChattedEgg(h)) === "green-egg" ? greenCode(h) : twoTwoFour(h);
  },
});
