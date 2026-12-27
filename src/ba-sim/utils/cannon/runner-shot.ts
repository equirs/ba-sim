import type { PlayerApi, RunnerView, Tile } from "../../core/api";
import { launcherDistance } from "./launcher-distance";
import { chebyshev } from "../../core/tile";
import { TICK } from "../../core/time";
import { chatCalls } from "../calls/chat-calls";
import { CANNON_RANGE, RUNNER_CYCLE_TICKS, RUNNER_SEARCHES } from "../../mechanics";

// how close to the launcher a teammate must be to count as at the cannon
const AT_THE_CANNON = 2;
// e.g. "shoot runner at 55.8", which gives the shooters' first click
const RUNNER_CALL = /^shoot runner at (\d+(?:\.\d)?)$/i;

/**
 * Returns the click time from the defender's "shoot runner" call, or null without one. The defender calls it for a
 * stray runner that the trap won't kill in time. It goes in public chat, which shooters can still see overhead with the
 * launcher open.
 */
export function runnerShotTime(p: PlayerApi): number | null {
  const [call] = chatCalls(p, RUNNER_CALL, { role: "defender" });
  return call === undefined ? null : Number(RUNNER_CALL.exec(call.text)![1]);
}

export function runnerShotCalled(p: PlayerApi): boolean {
  return runnerShotTime(p) !== null;
}

/**
 * Returns the runner that would currently be shot by the cannon: the nearest living one in range that isn't stunned, by
 * straight-line distance.
 *
 * @category Aiming
 */
export function runnerTarget(p: PlayerApi, launcher: Tile): RunnerView | null {
  const reach = ({ position }: RunnerView) => launcherDistance(position, launcher);
  const targets = p.game.runners.filter(
    (runner) => !runner.dying && !runner.stunned && chebyshev(runner.position, launcher) <= CANNON_RANGE,
  );
  return targets.sort((a, b) => reach(a) - reach(b))[0] ?? null;
}

// at defender level 2 and up
const SNIFF_DISTANCE = 5;

/** Returns the ticks until the runner's next search, if a player keeps rendering it. */
export function ticksToSearch(runner: RunnerView): number {
  let { cycleTick, movementCount } = runner;
  for (let ticks = 1; ticks <= 3 * RUNNER_CYCLE_TICKS; ticks++) {
    cycleTick = (cycleTick % RUNNER_CYCLE_TICKS) + 1;
    if (cycleTick === 1) {
      movementCount = (movementCount % 3) + 1;
    }
    if (RUNNER_SEARCHES[cycleTick] === movementCount) {
      return ticks;
    }
  }
  return Infinity;
}

/**
 * Returns the time the runner reaches the trap's stack, or null if it's out of reach. A runner heading for food beside
 * the trap only needs to walk there. Any other has to search first, with the trap in its sniff distance, though it may
 * move out of range before then.
 */
export function stackArrival(p: PlayerApi, runner: RunnerView, trap: Tile): number | null {
  const { target } = runner;
  if (target !== null && chebyshev(target.tile, trap) <= 1) {
    return p.time + chebyshev(runner.position, target.tile) * TICK;
  }
  const distance = chebyshev(runner.position, trap);
  return distance <= SNIFF_DISTANCE ? p.time + (ticksToSearch(runner) + distance - 1) * TICK : null;
}

/**
 * Returns whether the cannon is ready and the runner is in range.
 *
 * @category Aiming
 */
export function canShootRunner(p: PlayerApi, runner: RunnerView, launcher: Tile): boolean {
  return cannonReady(p, launcher) && chebyshev(runner.position, launcher) <= CANNON_RANGE;
}

const stepsFrom = (stack: Tile, { position }: RunnerView) =>
  Math.abs(position.x - stack.x) + Math.abs(position.y - stack.y);

/** Returns how many of the collector and attackers stand at the launcher. */
export function shootersAt(p: PlayerApi, launcher: Tile): number {
  return [...p.game.players("collector"), ...p.game.players("attacker")].filter(
    ({ position }) => chebyshev(position, launcher) <= AT_THE_CANNON,
  ).length;
}

/**
 * Returns how many reds each shooter fires at a stray runner. Two reds kill one, so two shooters fire one each, and a
 * lone shooter fires both.
 */
export function runnerShotsEach(p: PlayerApi, launcher: Tile): number {
  return shootersAt(p, launcher) >= 2 ? 1 : 2;
}

/**
 * Returns whether two shooters at the launcher have a red loaded, which lets them kill a stray at once. A lone
 * shooter's second red has to wait for the first to land, so holding the multikill is better.
 */
export function cannonReady(p: PlayerApi, launcher: Tile): boolean {
  return shootersAt(p, launcher) >= 2 && p.game.eggsLoaded("red") > 0;
}

/** Returns the id of the living runner farthest from the stack, which may still walk onto it after the call. */
export function strayId(p: PlayerApi, stack: Tile): number | null {
  const living = p.game.runners.filter(({ dying }) => !dying);
  return living.sort((a, b) => stepsFrom(stack, b) - stepsFrom(stack, a))[0]?.id ?? null;
}
