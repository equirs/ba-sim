import type { PlayerApi, RunnerView, Tile } from "../../core/api";
import { launcherDistance } from "./launcher-distance";
import { chebyshev } from "../../core/tile";
import { TICK } from "../../core/time";
import { chatCalls } from "../calls/chat-calls";
import { EAST_TRAP } from "../../tiles";
import { CANNON_RANGE, RUNNER_HUNT_RANGE } from "../../mechanics";
import { runnerFood } from "../penance/runner-food";
import { ticksUntilStep } from "../penance/runner-timers";

// how close to the launcher a teammate must be to count as at the cannon
const AT_THE_CANNON = 2;
const RUNNER_CALL = /^shoot runner$/i;

/**
 * Returns whether the defender called "shoot runner", for a stray runner that the trap won't kill in time. The call
 * goes in public chat, which shooters can still see overhead with the launcher open.
 */
export function runnerShotCalled(p: PlayerApi): boolean {
  return chatCalls(p, RUNNER_CALL, { role: "defender" }).length > 0;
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

// longer than any wait for a search, even after bad food
const SEARCH_WITHIN = 40;

/** Returns the ticks until the runner's next search, if a player keeps rendering it. */
export function ticksToSearch(runner: RunnerView): number {
  return ticksUntilStep(runner, SEARCH_WITHIN, ({ searches }) => searches) ?? Infinity;
}

/**
 * Returns the time the runner reaches the trap's stack, or null if it's out of reach. A runner heading for food beside
 * the trap only needs to walk there. Any other has to search first, with the trap in its hunt range, though it may
 * move out of range before then.
 */
export function stackArrival(p: PlayerApi, runner: RunnerView, trap: Tile): number | null {
  const food = runnerFood(p, runner);
  if (food !== null && chebyshev(food, trap) <= 1) {
    return p.time + chebyshev(runner.position, food) * TICK;
  }
  const distance = chebyshev(runner.position, trap);
  return distance <= RUNNER_HUNT_RANGE ? p.time + (ticksToSearch(runner) + distance - 1) * TICK : null;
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

/**
 * Returns whether the runner needs a shot, since the trap won't kill it in time. With charges left, that's only the last
 * living runner, or the one farthest from the stack.
 */
export function outlivesTrap(p: PlayerApi, runner: RunnerView, stack: Tile): boolean {
  const { east, west } = p.game.traps;
  const trap = chebyshev(stack, EAST_TRAP) <= 1 ? east : west;
  const others = p.game.runners.filter(({ dying, sighting }) => !dying && sighting !== runner.sighting);
  if (trap.charges === 0 || others.length === 0) {
    return true;
  }
  const steps = stepsFrom(stack, runner);
  return steps > 1 && others.every((other) => stepsFrom(stack, other) <= steps);
}
