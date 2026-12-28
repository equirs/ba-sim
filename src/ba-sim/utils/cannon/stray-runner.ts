import type { EggAim, PlayerApi, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { launcherDistance } from "./launcher-distance";
import { chebyshev } from "../../core/tile";
import { TICK } from "../../core/time";
import { EAST_LAUNCHER, EAST_TRAP, NORTH_OF_TRAP } from "../../tiles";
import { lastHealerOut } from "../penance/spawn-timing";
import { launcherTarget } from "./launcher-target";
import { loadReds } from "./collecting";
import { goesForFood, runnerFood } from "../penance/runner-food";
import { headsForTrapFood } from "../penance/runner-moves";
import { keepsLastEgg } from "./shooting";
import { CANNON_RANGE, RUNNER_HUNT_RANGE } from "../../mechanics";
import { luredTo } from "../penance/healer-targets";

// W9 Standard: a runner that outlives the main's cape, e.g. one runner 8 hard crashed to (38,36), gets shot by the team
// with the reds left.

// a runner this close to the trap food with no food to walk to has crashed there
const CRASHED_WITHIN = 8;
// an unlured healer this close to a runner can retarget it
const HEALER_NEAR = 7;

// roughly how long a runner in hunt range of the trap food takes to die there
const BACK_FROM_NEAR = 6.0;
// a runner with no food north of this row still comes past the trap food, while one south of it has missed it
const MISSED_TRAP_SOUTH_OF = 40;
// roughly how long a runner takes to reach the trap food after eating elsewhere, or from the north without food
const BACK_TO_TRAP = 10.8;
// the best wave end, which a runner dying at the trap by then doesn't delay
const TRAP_KILLS_BY = 87.0;

// whether the runner should die at the trap in time without a red, e.g. one that ate bad food and walks a few tiles
// away before coming back
function diesAtTrap(p: PlayerApi, runner: RunnerView): boolean {
  const { position } = runner;
  if (chebyshev(position, EAST_TRAP) <= RUNNER_HUNT_RANGE) {
    return p.time + BACK_FROM_NEAR <= TRAP_KILLS_BY;
  }
  const food = runnerFood(p, runner);
  const eats = food === null ? 0 : chebyshev(position, food) * TICK;
  const missed = !goesForFood(runner) && position.y < MISSED_TRAP_SOUTH_OF;
  return !missed && p.time + eats + BACK_TO_TRAP <= TRAP_KILLS_BY;
}

/**
 * Returns a living runner that the trap won't kill by about 87.0: one that crashed by the trap with no food to walk to,
 * or one walking to food away from it, e.g. leftovers on the mainstack. A fresh runner on its way in doesn't count.
 */
export function strayRunner(p: PlayerApi): RunnerView | undefined {
  const stray = (runner: RunnerView) =>
    !runner.dying &&
    !diesAtTrap(p, runner) &&
    (goesForFood(runner) ? !headsForTrapFood(p, runner) : chebyshev(runner.position, NORTH_OF_TRAP) <= CRASHED_WITHIN);
  return p.game.runners.find(stray);
}

// Whether to shoot the runner now. It has to be the nearest to the launcher, survive the reds already in flight, and
// have no unlured healer nearby that could heal it between shots.
function shotWindow(p: PlayerApi, runner: RunnerView): boolean {
  const distance = ({ position }: RunnerView) => launcherDistance(position, EAST_LAUNCHER);
  const nearest = p.game.runners.filter(({ dying }) => !dying).sort((a, b) => distance(a) - distance(b))[0];
  const flying = runner.eggHits.reduce((sum, { damage }) => sum + damage, 0);
  const inRange = chebyshev(runner.position, EAST_LAUNCHER) <= CANNON_RANGE;
  return nearest?.id === runner.id && inRange && !healerCouldHeal(p, runner) && flying < runner.hitpoints;
}

/** Returns whether an unlured healer is close enough to target the runner and heal it. Lured healers stay lured. */
export function healerCouldHeal(p: PlayerApi, runner: RunnerView): boolean {
  return p.game.healers.some(
    (healer) =>
      !healer.dying && chebyshev(healer.position, runner.position) <= HEALER_NEAR && luredTo(p, healer) === null,
  );
}

// whether a click sent now lands during the main's stall, which holds the egg count, so shots don't use up eggs
function stalled(p: PlayerApi): boolean {
  return (p.game.stallEndsOn ?? 0) > p.game.tick + 1;
}

/**
 * Keeps the east launcher open and fires reds at the healers during the main's stalls, from the cape on, once the last
 * healer is out. A stray runner takes priority whenever no healer could heal it, e.g. one that hard crashed south. With
 * `hopper`, the player loads the reds it carries for that runner once the cape's stall ends, e.g. the collector's last
 * red. Stops once the reds run out after the cape.
 *
 * @category Stalled shots
 */
export function* shootCapesAndStrayRunner(p: PlayerApi, { hopper }: { hopper?: Tile } = {}): ScriptSteps {
  let caped = false;
  let reloaded = hopper === undefined;
  while ((p.game.healersKilled < p.game.healersTotal || p.game.runnersLeft > 0) && !capeSpentReds(p, caped)) {
    caped ||= lastHealerOut(p) && stalled(p);
    const shot = nextShot(p, caped, !reloaded);
    if (shot === "reload") {
      reloaded = true;
      p.note("loaded the last red for a stray runner");
      yield* loadReds(p, hopper!);
    } else if (shot !== null && p.me.launcherOpen) {
      // with the launcher open, the shot goes on the tick it's decided
      yield* p.shoot(EAST_LAUNCHER, "red", shot);
    } else {
      yield* !p.me.launcherOpen && p.me.idle ? p.send(p.clicks.openLauncher(EAST_LAUNCHER)) : p.wait();
    }
  }
}

// whether the cape is over with no reds loaded, which leaves the rest to the cleanup, unless the player holds a last
// red for a stray runner
function capeSpentReds(p: PlayerApi, caped: boolean): boolean {
  const forStray = p.me.count("red-egg") > 0 && strayRunner(p) !== undefined;
  return caped && !stalled(p) && p.game.eggsLoaded("red") === 0 && !forStray;
}

// What the player does next. A stray runner that can be shot comes first, though the last red is kept for the cape.
// From the cape on, shoot a healer during a stall, then reload for the stray.
function nextShot(p: PlayerApi, caped: boolean, mayReload: boolean): "reload" | EggAim | null {
  const loaded = p.game.eggsLoaded("red") > 0;
  const stray = p.game.runnersToSpawn === 0 ? strayRunner(p) : undefined;
  if (stray !== undefined && strayShotDue(p, stray, caped)) {
    return "runner";
  }
  if (caped && stalled(p)) {
    return loaded && launcherTarget(p, EAST_LAUNCHER) !== undefined ? "healer" : null;
  }
  return caped && stray !== undefined && mayReload ? "reload" : null;
}

// whether to fire a red at the stray now, which can't be the last one loaded before the cape
function strayShotDue(p: PlayerApi, stray: RunnerView, caped: boolean): boolean {
  return p.game.eggsLoaded("red") > 0 && shotWindow(p, stray) && (caped || !keepsLastEgg(p, "red"));
}
