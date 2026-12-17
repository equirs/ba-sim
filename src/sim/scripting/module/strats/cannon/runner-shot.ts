import type { PlayerApi, RunnerView, Tile } from "../../core/api";
import { launcherDistance } from "./launcher-distance";
import { chebyshev } from "../../core/tile";
import { TICK } from "../../core/time";
import { chatCalls } from "../calls/chat-calls";

// the launcher's reach
const CANNON_RANGE = 15;
// how far from the launcher a teammate counts as at the cannon
const AT_THE_CANNON = 2;
// e.g. "shoot runner at 55.8", which gives the shooters' first click
const RUNNER_CALL = /^shoot runner at (\d+(?:\.\d)?)$/i;

/**
 * Returns the click time of the defender's "shoot runner" call, for a stray runner the trap won't kill in time, or null
 * without one. The call goes in public chat, which a shooter with the launcher open still sees overhead.
 */
export function runnerShotTime(p: PlayerApi): number | null {
  const [call] = chatCalls(p, RUNNER_CALL, { role: "defender" });
  return call === undefined ? null : Number(RUNNER_CALL.exec(call.text)![1]);
}

export function runnerShotCalled(p: PlayerApi): boolean {
  return runnerShotTime(p) !== null;
}

/** Returns the runner a shot from the launcher hits: the nearest living one in reach, by actual distance. */
export function runnerTarget(p: PlayerApi, launcher: Tile): RunnerView | null {
  const reach = ({ position }: RunnerView) => launcherDistance(position, launcher);
  const targets = p.game.runners.filter(
    (runner) => !runner.dying && !runner.stunned && chebyshev(runner.position, launcher) <= CANNON_RANGE,
  );
  return targets.sort((a, b) => reach(a) - reach(b))[0] ?? null;
}

const CYCLE_TICKS = 10;
// the movement count a runner searches with on each cycle tick
const SEARCH_COUNTS: Partial<Record<number, number>> = { 2: 2, 3: 3, 4: 1, 5: 2, 6: 3 };
// at defender level 2 and up
const SNIFF_DISTANCE = 5;

/** Returns the ticks until the runner's next search, if a player keeps rendering it. */
export function ticksToSearch(runner: RunnerView): number {
  let { cycleTick, movementCount } = runner;
  for (let ticks = 1; ticks <= 3 * CYCLE_TICKS; ticks++) {
    cycleTick = (cycleTick % CYCLE_TICKS) + 1;
    if (cycleTick === 1) {
      movementCount = (movementCount % 3) + 1;
    }
    if (SEARCH_COUNTS[cycleTick] === movementCount) {
      return ticks;
    }
  }
  return Infinity;
}

/**
 * Returns the time a runner reaches the trap's stack, for food beside the trap. Other runners come after their next
 * search if the trap is in sniff distance, though they may move out of it first. Null for a runner out of reach.
 */
export function stackArrival(p: PlayerApi, runner: RunnerView, trap: Tile): number | null {
  const { target } = runner;
  if (target !== null && chebyshev(target.tile, trap) <= 1) {
    return p.time + chebyshev(runner.position, target.tile) * TICK;
  }
  const distance = chebyshev(runner.position, trap);
  return distance <= SNIFF_DISTANCE ? p.time + (ticksToSearch(runner) + distance - 1) * TICK : null;
}

/** Returns whether the cannon is ready and the runner in its reach. */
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
 * Returns how many reds each shooter fires at a stray: two reds kill a runner, so one each for two shooters, or both
 * from a lone one.
 */
export function runnerShotsEach(p: PlayerApi, launcher: Tile): number {
  return shootersAt(p, launcher) >= 2 ? 1 : 2;
}

/**
 * Returns whether two shooters at the launcher have a red loaded, which kill a stray at once. A lone shooter's second
 * red waits out the first one's flight, which holding the multikill beats.
 */
export function cannonReady(p: PlayerApi, launcher: Tile): boolean {
  return shootersAt(p, launcher) >= 2 && p.game.eggsLoaded("red") > 0;
}

/**
 * Returns the one living runner off the stack beside the trap, if the cannon can shoot it once the runners on the stack
 * are dying. Null with two runners off the stack, or the cannon not ready.
 */
export function strayToShoot(p: PlayerApi, stack: Tile, launcher: Tile): RunnerView | null {
  const strays = p.game.runners.filter((runner) => !runner.dying && stepsFrom(stack, runner) > 1);
  const [stray] = strays;
  const ready = strays.length === 1 && cannonReady(p, launcher);
  return ready && chebyshev(stray!.position, launcher) <= CANNON_RANGE ? stray! : null;
}

/** Returns the id of the living runner furthest from the stack, which can walk onto it after the call. */
export function strayId(p: PlayerApi, stack: Tile): number | null {
  const living = p.game.runners.filter(({ dying }) => !dying);
  return living.sort((a, b) => stepsFrom(stack, b) - stepsFrom(stack, a))[0]?.id ?? null;
}
