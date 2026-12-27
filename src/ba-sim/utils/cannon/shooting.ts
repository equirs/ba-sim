import type { EggAim, EggColor, PlayerApi, Role, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { outlivesPoison } from "../penance/poison";
import { EAST_LAUNCHER, WEST_CANNON, WEST_LAUNCHER } from "../../tiles";
import { leftoversOutlive, LONGEST_FLIGHT_TICKS, WORTH_EGGS_TICKS } from "./leftover-penance";
import { launcherTarget } from "./launcher-target";
import { runnerShotsEach, runnerShotTime, runnerTarget, strayId } from "./runner-shot";
import { TICK } from "../../core/time";

/**
 * Returns the color of egg to fire: red if any are loaded, else green, else none.
 *
 * @category Shooting
 */
export function loadedEgg({ game }: PlayerApi): EggColor | null {
  if (game.eggsLoaded("red") > 0) {
    return "red";
  }
  return game.eggsLoaded("green") > 0 ? "green" : null;
}

/**
 * Returns whether a click sent now lands during the scroller's stall. The stall holds the egg count, so shots during it
 * don't use up eggs. A shot after it would close an interface holding the wave end check, so teams stop shooting before
 * it ends.
 *
 * @category Stalled shots
 */
export function clickLandsInStall({ game }: PlayerApi): boolean {
  return game.stallEndsOn !== null && game.tick + 1 < game.stallEndsOn;
}

/**
 * Returns whether a shot now would fire the last loaded egg of the color outside the scroller's stall. Teams keep it
 * loaded until the main's cape, since the stall lets everyone keep firing it. Teammates in view at a launcher take the
 * spare eggs in order: collector, attacker, defender, healer.
 *
 * @example
 * ```ts
 * if (!keepsLastEgg(d, "red")) {
 *   yield* d.shoot(EAST_LAUNCHER, "red", "healer");
 * }
 * ```
 *
 * @category Shooting
 */
export function keepsLastEgg(p: PlayerApi, color: EggColor): boolean {
  return !clickLandsInStall(p) && p.game.eggsLoaded(color) <= 1 + shootersAhead(p);
}

// the order that teammates at a launcher take spare eggs in, so two don't fire the last spare on the same tick
const SPARE_EGG_ORDER: readonly Role[] = ["collector", "attacker", "defender", "healer"];
const AT_LAUNCHER = 1;

// how many teammates in view beside a launcher take a spare egg before the player
function shootersAhead(p: PlayerApi): number {
  const team = SPARE_EGG_ORDER.flatMap((role) => p.game.players(role));
  const mine = team.findIndex((teammate) => teammate.slot === p.me.slot);
  const atLauncher = (at: Tile) =>
    [EAST_LAUNCHER, WEST_LAUNCHER].some((launcher) => chebyshev(at, launcher) <= AT_LAUNCHER);
  const ahead = team.filter(
    (teammate, i) => i < mine && teammate.seenOn === p.game.tick && atLauncher(teammate.position),
  );
  return ahead.length;
}

function healerAlive({ game }: PlayerApi): boolean {
  return game.healers.some(({ dying }) => !dying);
}

/**
 * Waits for the scroller's stall, then shoots the healers until it's about to end.
 *
 * @category Stalled shots
 */
export function* shootDuringStall(p: PlayerApi, launcher: Tile): ScriptSteps {
  yield* p.waitUntil(() => clickLandsInStall(p) || !healerAlive(p), Infinity);
  while (clickLandsInStall(p) && healerAlive(p)) {
    const egg = loadedEgg(p);
    if (egg === null) {
      return;
    }
    yield* p.shoot(launcher, egg, "healer");
  }
}

/**
 * Fires a loaded egg at the healers at each of the times that lands in the scroller's stall, e.g. a team's set shot
 * times. Skips a time if it already passed, no egg is loaded, or the launcher isn't open yet, so the later shots stay
 * on time. Stops once no healers are alive.
 *
 * @example
 * ```ts
 * yield* shootOnTimes(d, WEST_LAUNCHER, [55.8, 58.8, 61.8]);
 * ```
 *
 * @category Shooting
 */
export function* shootOnTimes(p: PlayerApi, launcher: Tile, times: readonly number[]): ScriptSteps {
  for (const at of times.filter((time) => time >= p.time - TICK / 2)) {
    yield* p.waitUntilTime(at);
    if (!healerAlive(p)) {
      return;
    }
    const egg = loadedEgg(p);
    if (!p.me.launcherOpen && p.me.idle) {
      yield* p.send(p.clicks.openLauncher(launcher));
    } else if (egg !== null && p.me.launcherOpen && clickLandsInStall(p)) {
      yield* p.shoot(launcher, egg, "healer");
    }
  }
}

/**
 * Clicks the open launcher each tick until a shot goes off, the launcher closes, or no eggs of the color are loaded,
 * e.g. while newly loaded eggs aren't ready or nothing is in range.
 *
 * @category Shooting
 */
export function* fireWhenReady(p: PlayerApi, egg: EggColor, at: EggAim): ScriptSteps {
  while (p.me.idle && p.me.launcherOpen && p.game.eggsLoaded(egg) > 0) {
    yield* p.send(p.clicks.fire(egg, at));
  }
}

/**
 * Returns whether the defender isn't on the west cannon tile yet, meant to be checked at 34.8. A defender who gets
 * there later opens the launcher after 36.0 and shoots a tick late. This stands in for the defender calling it in chat.
 */
export function defenderLateToWestCannon({ game }: PlayerApi): boolean {
  const [defender] = game.players("defender");
  return defender !== undefined && !sameTile(defender.position, WEST_CANNON);
}

// fires one red from the launcher, opening it first, and returns whether the shot went off
function* fireRed(p: PlayerApi, launcher: Tile, at: EggAim): ScriptSteps<boolean> {
  if (!p.me.launcherOpen) {
    yield* p.send(p.clicks.openLauncher(launcher));
    yield* p.waitUntil(() => p.me.launcherOpen || p.me.idle);
  }
  yield* p.send(p.clicks.fire("red", at));
  // a shot stalls the shooter while the egg flies; with nothing in range, the click does nothing
  const fired = !p.me.idle;
  yield* p.waitUntil(() => p.me.idle);
  return fired;
}

/**
 * What a shooter at the cannon does: how many reds to shoot at the healers before the stall, and how to handle the
 * defender's runner call.
 *
 * @category Shooting
 */
export interface CannonPlan {
  /** The reds to shoot at the healers before the scroller's stall. */
  readonly healerShots: number;
  /** Returns whether to hold healer shots before the stall, e.g. while a shot could kill a healer too early. */
  readonly holdFire?: () => boolean;
  /** How long to stay at the cannon for a "shoot runner" call. The shooter stays longer while runners are alive. */
  readonly runnerCallBy: number;
  /**
   * The tile beside the trap that the runners stack on. A "shoot runner" call is for the one runner that isn't on it.
   */
  readonly stack: Tile;
  /**
   * Returns when the scroller is known to click its stall, e.g. from a called cape, or null. A click on the same tick
   * lands in the stall before it shows.
   */
  readonly stallClick?: () => number | null;
}

/**
 * Returns whether a click now lands in the stall, or on the plan's known stall click.
 *
 * @category Stalled shots
 */
export function clickInKnownStall(p: PlayerApi, { stallClick }: Pick<CannonPlan, "stallClick">): boolean {
  const click = stallClick?.() ?? null;
  const onClick = click !== null && Math.abs(p.time - click) < TICK / 2;
  return clickLandsInStall(p) || onClick;
}

/**
 * Returns a plan that shoots as many reds as it can at the healer with the spawn order before the scroller's stall,
 * while the launcher targets that healer. Keeps one red loaded for the stall, then shoots any healer during it.
 *
 * @category Shooting
 */
export function shotsAtHealer(p: PlayerApi, launcher: Tile, healer: number): CannonPlan {
  return {
    healerShots: Infinity,
    holdFire: () => launcherTarget(p, launcher)?.id !== healer || p.game.eggsLoaded("red") <= 1,
    runnerCallBy: 0,
    stack: launcher,
  };
}

interface CannonState {
  healersShot: number;
  runnerShot: boolean;
  runnerShots: number;
  sawStall: boolean;
  /** The id of the runner that the "shoot runner" call is for, set when the call is first seen. */
  strayId: number | null;
}

function wantsRunnerShot(p: PlayerApi, state: CannonState): boolean {
  const at = runnerShotTime(p);
  return !state.runnerShot && at !== null && p.time >= at - TICK / 2;
}

// a healer shot stalls the shooter while the egg flies, which can't overlap with a called runner shot
function healerShotDue(p: PlayerApi, plan: CannonPlan, state: CannonState, stalled: boolean): boolean {
  const at = state.runnerShot ? null : runnerShotTime(p);
  const clear = at === null || p.time + (LONGEST_FLIGHT_TICKS + 1) * TICK <= at + TICK / 2;
  const beforeStall =
    !state.sawStall && state.healersShot < plan.healerShots && !(plan.holdFire?.() ?? false) && !keepsLastEgg(p, "red");
  return clear && healerAlive(p) && p.game.eggsLoaded("red") > 0 && (stalled || beforeStall);
}

// whether the healers are dead or the stall is over, and any runner call is handled or no longer expected
function cannonDone(p: PlayerApi, plan: CannonPlan, state: CannonState, stalled: boolean): boolean {
  const healersDone = !healerAlive(p) || (state.sawStall && !stalled);
  // the defender calls for a runner left alive by an empty trap, so shooters stay while any are alive
  const runnersLive = p.game.runners.some(({ dying }) => !dying);
  const runnerDone = state.runnerShot || (runnerShotTime(p) === null && p.time >= plan.runnerCallBy && !runnersLive);
  return healersDone && runnerDone;
}

// Waits for the stray to become the launcher's target, which happens once the runners on the stack are dying. A stray
// that's dying or gone doesn't need a shot.
function* shootRunner(p: PlayerApi, launcher: Tile, stack: Tile, state: CannonState): ScriptSteps {
  state.strayId ??= strayId(p, stack);
  const stray = p.game.runners.find(({ id, dying }) => id === state.strayId && !dying);
  if (stray === undefined) {
    state.runnerShot = true;
    return;
  }
  if (runnerTarget(p, launcher)?.id === stray.id && p.game.eggsLoaded("red") > 0) {
    state.runnerShots += (yield* fireRed(p, launcher, "runner")) ? 1 : 0;
    state.runnerShot = state.runnerShots >= runnerShotsEach(p, launcher);
  } else {
    yield* p.wait();
  }
}

/**
 * Shoots from the cannon until its jobs are done. A "shoot runner" call takes priority: from the called time, the
 * shooter fires one red at the runner, or two if alone, once it's the launcher's target. No healer shot may still be in
 * flight then. Otherwise, fires the plan's healer shots before the scroller's stall, then any loaded red at the healers
 * during it, stopping before it ends.
 *
 * @category Shooting
 */
export function* shootAtTheCannon(p: PlayerApi, launcher: Tile, plan: CannonPlan): ScriptSteps {
  const state: CannonState = { healersShot: 0, runnerShot: false, runnerShots: 0, sawStall: false, strayId: null };
  let stalled = clickLandsInStall(p);
  while (!cannonDone(p, plan, state, stalled)) {
    state.sawStall ||= stalled;
    if (wantsRunnerShot(p, state)) {
      yield* shootRunner(p, launcher, plan.stack, state);
    } else if (healerShotDue(p, plan, state, clickInKnownStall(p, plan))) {
      const held = clickInKnownStall(p, plan);
      const fired = yield* fireRed(p, launcher, "healer");
      state.healersShot += fired && !held ? 1 : 0;
    } else {
      yield* p.wait();
    }
    stalled = clickLandsInStall(p);
  }
}

/**
 * Fires reds at the nearest healer whenever one is loaded. Stops once the wave's healers are dead, or the reds run out
 * after the scroller's first stall. The last red waits for that stall (see {@link keepsLastEgg}).
 *
 * @category Shooting
 */
export function* shootHealers(p: PlayerApi, launcher: Tile): ScriptSteps {
  const living = () => p.game.healers.some(({ dying }) => !dying);
  const sawStall = stallSeen(p);
  while (p.game.healersKilled < p.game.healersTotal && !redsSpent(p, sawStall())) {
    const free = sawStall() || !keepsLastEgg(p, "red");
    yield* living() && p.game.eggsLoaded("red") > 0 && free ? p.shoot(launcher, "red", "healer") : p.wait();
  }
}

// whether every loaded and carried red is gone, with the scroller's stall over
function redsSpent(p: PlayerApi, sawStall: boolean): boolean {
  const stalled = (p.game.stallEndsOn ?? 0) > p.game.tick;
  return sawStall && !stalled && p.game.eggsLoaded("red") === 0 && p.me.count("red-egg") === 0;
}

// returns a check for whether a click has landed in the scroller's stall since this was called
function stallSeen(p: PlayerApi): () => boolean {
  let seen = false;
  return () => (seen ||= clickLandsInStall(p));
}

/**
 * Fires reds like {@link shootHealers}, then loads any reds still carried once the hopper is empty, e.g. a 6th red that
 * didn't fit. Doesn't reload if the penance will die soon anyway. The hopper can't run out during the scroller's stall,
 * so a reload comes after it. Stops once those reds run out too.
 *
 * @category Shooting
 */
export function* shootAndReload(c: PlayerApi, launcher: Tile, hopper: Tile): ScriptSteps {
  const sawStall = stallSeen(c);
  while (c.game.healersKilled < c.game.healersTotal && !redsSpent(c, sawStall())) {
    const free = sawStall() || !keepsLastEgg(c, "red");
    const reloads = c.game.eggsLoaded("red") === 0 && c.me.count("red-egg") > 0;
    if (reloads && leftoversOutlive(c, WORTH_EGGS_TICKS)) {
      const reds = c.me.count("red-egg");
      yield* c.send(c.clicks.loadHopper(hopper));
      yield* c.waitUntil(() => c.me.count("red-egg") < reds || c.game.healersKilled >= c.game.healersTotal);
    } else {
      const living = c.game.healers.some(({ dying }) => !dying);
      yield* living && c.game.eggsLoaded("red") > 0 && free ? c.shoot(launcher, "red", "healer") : c.wait();
    }
  }
}

/**
 * Opens the launcher and fires spare reds while it targets a healer that poison won't kill by the tick, e.g. the 48s.
 * Stops at `until` or the scroller's next stall, and leaves one red loaded for that stall. Shots wait while `hold` is
 * true. Only one player should run this, since each counts the spare reds when it starts.
 *
 * @category Shooting
 */
export function* shootRpsEarly(
  p: PlayerApi,
  launcher: Tile,
  byTick: number,
  { until, hold = () => false }: { readonly until: number; readonly hold?: () => boolean },
): ScriptSteps {
  let spare = p.game.eggsLoaded("red") - 1;
  const stallBefore = p.game.stallEndsOn;
  while (spare > 0 && p.game.stallEndsOn === stallBefore && p.time < until) {
    const healer = launcherTarget(p, launcher);
    if (healer !== undefined && outlivesPoison(healer, p.game.tick, byTick) && !hold() && !keepsLastEgg(p, "red")) {
      yield* p.shoot(launcher, "red", "healer");
      spare--;
    } else if (!p.me.launcherOpen && p.me.idle) {
      yield* p.send(p.clicks.openLauncher(launcher));
    } else {
      yield* p.wait();
    }
  }
}
