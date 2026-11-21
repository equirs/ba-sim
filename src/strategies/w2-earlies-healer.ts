import { healerScript, tile, type HealerApi, type ScriptSteps } from "ba-sim";
import { feedOffRunnerPaths, feedUpTo, feedWarilyOffRunnerPaths, waitForChattedEgg } from "ba-sim/strats";
import { RUNNER_SPAWN } from "ba-sim/tiles";

const EAST_OF_RUNNER_SPAWN = tile(RUNNER_SPAWN.x + 1, RUNNER_SPAWN.y);
// near the runner cave, where the 18s comes to the player and the block is a step away
const NEAR_CAVE = tile(37, 46);
const EIGHTEEN_SECOND = 3;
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

// 2(14.4)-2(15)-4, so the healers die by 30.0 and can't heal runners hit by greens. Waits near the runner cave for the
// 18s, and leaves it in time to block the 24s runner's east movement. Feeds off runner paths, since a bumped runner can
// lose sight of the trap food.
function* greenCode(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(tile(42, 42)));
  yield* h.waitUntilTime(9.0);
  yield* feedUpTo(h, 1, 1);
  yield* h.send(h.clicks.walk(tile(40, 42)));
  yield* h.waitUntilTime(12.0);
  yield* feedOffRunnerPaths(h, 2, 1);
  yield* h.waitUntilTime(14.4);
  // the 12s follows the defender west from 15.0, so it can't wait for a 6s that wanders
  let sixSecondFed = yield* feedOffRunnerPaths(h, 1, 1, 15.0);
  yield* feedOffRunnerPaths(h, 2, 1);
  if (sixSecondFed === 0) {
    sixSecondFed = yield* feedOffRunnerPaths(h, 1, 1, 18.0);
  }
  if (h.time < 18.0) {
    yield* h.walkTo(NEAR_CAVE);
  }
  yield* h.waitUntilTime(18.0);
  const eaten = yield* feedWarilyOffRunnerPaths(h, EIGHTEEN_SECOND, 4, () => leaveForBlock(h));
  yield* h.walkTo(EAST_OF_RUNNER_SPAWN);
  yield* h.waitUntilTime(FIRST_MOVEMENT);
  // a blocked runner keeps heading east until its movement ends
  const blocked = h.game.runners.at(-1)?.id;
  const headingEast = () => {
    const runner = blocked === undefined ? undefined : h.game.runner(blocked);
    return runner !== undefined && !runner.dying && runner.destination.x > EAST_OF_RUNNER_SPAWN.x;
  };
  yield* h.waitUntil(() => !headingEast());
  yield* feedUpTo(h, EIGHTEEN_SECOND, 4 - eaten);
  yield* feedUpTo(h, 1, 1 - sixSecondFed);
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
