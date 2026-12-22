import type { EggAim, PlayerApi, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { launcherDistance } from "./launcher-distance";
import { chebyshev } from "../../core/tile";
import { EAST_LAUNCHER, NORTH_OF_TRAP } from "../../tiles";
import { lastHealerOut } from "../w9-blue/bad-blue";
import { launcherTarget } from "./cannon-cues";
import { loadReds } from "./collecting";
import { headsForTrapFood } from "../penance/runner-moves";
import { keepsLastEgg } from "./shooting";

// W9 Standard: a runner that outlives the main's cape, e.g. one runner 8 hard crashed to (38,36), gets shot by the team
// with the reds left (user).

// a runner with no food this close to the trap food crashed there
const CRASHED_WITHIN = 8;
const CANNON_RANGE = 15;
// an unlured healer this close to a runner can retarget it
const HEALER_NEAR = 7;

/**
 * Returns a living runner the trap won't kill soon: one crashed by the trap with no food to walk to, or one walking to
 * food away from the trap, e.g. the mainstack's leftovers. A fresh runner on its way in isn't one.
 */
export function strayRunner(p: PlayerApi): RunnerView | undefined {
  const stray = (runner: RunnerView) =>
    !runner.dying &&
    (runner.target === null ? chebyshev(runner.position, NORTH_OF_TRAP) <= CRASHED_WITHIN : !headsForTrapFood(runner));
  return p.game.runners.find(stray);
}

// Whether a shot now hits the runner, the nearest to the launcher, with no healer near it that could retarget it and
// heal it between the team's shots, and the reds flying at it short of a kill. Lured healers stay lured (user).
function shotWindow(p: PlayerApi, runner: RunnerView): boolean {
  const distance = ({ position }: RunnerView) => launcherDistance(position, EAST_LAUNCHER);
  const nearest = p.game.runners.filter(({ dying }) => !dying).sort((a, b) => distance(a) - distance(b))[0];
  const flying = runner.eggHits.reduce((sum, { damage }) => sum + damage, 0);
  const inRange = chebyshev(runner.position, EAST_LAUNCHER) <= CANNON_RANGE;
  return nearest?.id === runner.id && inRange && !healerCouldHeal(p, runner) && flying < runner.hitpoints;
}

/** Returns whether an unlured healer is near enough to retarget the runner and heal it. Lured ones stay lured (user). */
export function healerCouldHeal(p: PlayerApi, runner: RunnerView): boolean {
  return p.game.healers.some(
    ({ dying, target, position }) =>
      !dying && target?.kind !== "player" && chebyshev(position, runner.position) <= HEALER_NEAR,
  );
}

// a click sent now lands during the main's stall, which holds the egg count, so shots then cost no eggs
function stalled(p: PlayerApi): boolean {
  return (p.game.stallEndsOn ?? 0) > p.game.tick + 1;
}

/**
 * Keeps the east launcher open and fires reds at the healers during the main's stalls from the cape on, once the last
 * healer is out. A stray runner gets the reds first whenever no healer could heal it, e.g. one hard crashed south
 * (user). With `hopper`, the player first loads the reds it carries for that runner once the cape's stall ends, as the
 * collector does with its last red (user). Ends once the reds run out after the cape.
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

// whether the cape is over with no reds loaded, which leaves the rest to the cleanup, unless the player's last red is for a
// stray runner
function capeSpentReds(p: PlayerApi, caped: boolean): boolean {
  const forStray = p.me.count("red-egg") > 0 && strayRunner(p) !== undefined;
  return caped && !stalled(p) && p.game.eggsLoaded("red") === 0 && !forStray;
}

// What the player does next: shoot a stray runner in its window (keeping the last red for the cape), shoot a healer
// during a stall from the cape on, or reload for the stray once the cape's stall ends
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

// a red at the stray in its window, which before the cape doesn't take the last red loaded
function strayShotDue(p: PlayerApi, stray: RunnerView, caped: boolean): boolean {
  return p.game.eggsLoaded("red") > 0 && shotWindow(p, stray) && (caped || !keepsLastEgg(p, "red"));
}
