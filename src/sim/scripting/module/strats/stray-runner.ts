import type { EggAim, PlayerApi, RunnerView, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile } from "../core/tile";
import { EAST_LAUNCHER, NORTH_OF_TRAP } from "../tiles";
import { lastHealerOut } from "./bad-blue";
import { launcherTarget } from "./cannon-cues";
import { loadReds } from "./collecting";

// W9 Standard: a runner that outlives the main's cape, e.g. one runner 8 hard crashed to (38,36), gets shot by the team
// with the reds left (user).

// a runner this close to the trap food on its way there dies at the trap
const AT_THE_TRAP = 2;
const CANNON_RANGE = 15;

/**
 * Returns a living runner the trap won't kill soon: one with no food to walk to, or food away from the trap, e.g. the
 * mainstack's leftovers.
 */
export function strayRunner(p: PlayerApi): RunnerView | undefined {
  const toTheTrap = ({ target, position }: RunnerView) =>
    target !== null && sameTile(target.tile, NORTH_OF_TRAP) && chebyshev(position, NORTH_OF_TRAP) <= AT_THE_TRAP;
  return p.game.runners.find((runner) => !runner.dying && !toTheTrap(runner));
}

// Whether a shot now hits the runner, the nearest to the launcher, and no healer targets it, whose spray would heal it
// between the team's shots (user)
function shotWindow(p: PlayerApi, runner: RunnerView): boolean {
  const distance = ({ position }: RunnerView) => Math.hypot(position.x - EAST_LAUNCHER.x, position.y - EAST_LAUNCHER.y);
  const nearest = p.game.runners.filter(({ dying }) => !dying).sort((a, b) => distance(a) - distance(b))[0];
  const healed = p.game.healers.some(
    ({ dying, target }) => !dying && target?.kind === "runner" && target.id === runner.id,
  );
  return nearest?.id === runner.id && chebyshev(runner.position, EAST_LAUNCHER) <= CANNON_RANGE && !healed;
}

// a click sent now lands during the main's stall, which holds the egg count, so shots then cost no eggs
function stalled(p: PlayerApi): boolean {
  return (p.game.stallEndsOn ?? 0) > p.game.tick + 1;
}

/**
 * Keeps the east launcher open and fires reds at the healers during the main's stalls from the cape on, once the last
 * healer is out. After the cape, a stray runner gets the reds loaded instead, while no healer targets it, since a
 * spray heals it (user). With `hopper`, the player first loads the reds it carries for that runner, as the collector
 * does with its last red (user).
 */
export function* shootCapesAndStrayRunner(p: PlayerApi, { hopper }: { hopper?: Tile } = {}): ScriptSteps {
  let caped = false;
  let reloaded = hopper === undefined;
  while (p.game.healersKilled < p.game.healersTotal || p.game.runnersLeft > 0) {
    caped ||= lastHealerOut(p) && stalled(p);
    const shot = caped ? nextShot(p, !reloaded) : null;
    if (shot === "reload") {
      reloaded = true;
      p.note("loaded the last red for a stray runner");
      yield* loadReds(p, hopper!);
    } else if (shot !== null) {
      yield* p.shoot(EAST_LAUNCHER, "red", shot);
    } else {
      yield* !p.me.launcherOpen && p.me.idle ? p.send(p.clicks.openLauncher(EAST_LAUNCHER)) : p.wait();
    }
  }
}

// What the player does next once the cape started: reload for a stray runner after the stall, shoot it, shoot a healer
// during a stall, or nothing
function nextShot(p: PlayerApi, mayReload: boolean): "reload" | EggAim | null {
  const loaded = p.game.eggsLoaded("red") > 0;
  if (stalled(p)) {
    return loaded && launcherTarget(p, EAST_LAUNCHER) !== undefined ? "healer" : null;
  }
  const stray = strayRunner(p);
  if (stray === undefined) {
    return null;
  }
  return mayReload ? "reload" : loaded && shotWindow(p, stray) ? "runner" : null;
}
