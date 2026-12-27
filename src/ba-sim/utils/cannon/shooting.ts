import type { EggAim, EggColor, HealerView, PlayerApi, Role, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { outlivesPoison } from "../penance/poison";
import { EAST_LAUNCHER, WEST_CANNON, WEST_LAUNCHER } from "../../tiles";
import { leftoversOutlive, LONGEST_FLIGHT_TICKS, WORTH_EGGS_TICKS } from "./leftover-penance";
import { launcherDistance } from "./launcher-distance";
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

/** Returns the living healer a red fired from the launcher now hits: the nearest to it. */
export function healerInLine({ game }: PlayerApi, launcher: Tile): HealerView | undefined {
  const distance = ({ position }: HealerView) => launcherDistance(position, launcher);
  return game.healers.filter(({ dying }) => !dying).sort((a, b) => distance(a) - distance(b))[0];
}

/**
 * Returns whether a click sent now lands during the scroller's stall. A stall holds the egg count, so a shot then leaves
 * the eggs loaded. A shot after it would dismiss an interface holding the wave end check, so teams stop before it ends.
 *
 * @category Stalled shots
 */
export function clickLandsInStall({ game }: PlayerApi): boolean {
  return game.stallEndsOn !== null && game.tick + 1 < game.stallEndsOn;
}

/**
 * Returns whether a shot now would fire the last egg of the color loaded outside the scroller's stall. Teams keep it
 * loaded until the main's cape, whose stall it holds for every shot during it. A teammate in view at a launcher who
 * comes first (collector, attacker, defender, healer) takes the last spare.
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

// the order teammates at a launcher take a spare egg in, so two don't fire the last spare on the same tick
const SPARE_EGG_ORDER: readonly Role[] = ["collector", "attacker", "defender", "healer"];
const AT_LAUNCHER = 1;

// the teammates in view beside a launcher who take a spare egg before the player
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
 * Waits for the scroller's stall, then shoots the healers until it is about to end.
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
 * Fires a loaded egg at the healers on each of the times that lands in the scroller's stall, e.g. a team's set shot
 * times. A time already past, or with no egg loaded or the launcher not open yet, goes without a shot so the later ones
 * stay on time, e.g. while the collector loads late. Stops once no healer lives.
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
 * Fires from the open launcher each tick until a shot goes off, the launcher closes or no eggs of the color are loaded,
 * e.g. while eggs just loaded aren't ready or nothing is in range.
 *
 * @category Shooting
 */
export function* fireWhenReady(p: PlayerApi, egg: EggColor, at: EggAim): ScriptSteps {
  while (p.me.idle && p.me.launcherOpen && p.game.eggsLoaded(egg) > 0) {
    yield* p.send(p.clicks.fire(egg, at));
  }
}

/**
 * Returns whether the defender is off the west cannon tile, read at 34.8: one that reaches it later opens the launcher
 * after 36.0 and shoots a tick late. Stands in for the defender calling it in chat.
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
  // a shot stalls the shooter for its flight; with nothing in range the click does nothing
  const fired = !p.me.idle;
  yield* p.waitUntil(() => p.me.idle);
  return fired;
}

/**
 * What a shooter at the cannon does: reds at the healers before the stall, and the defender's runner call.
 *
 * @category Shooting
 */
export interface CannonPlan {
  /** The reds to shoot at the healers before the scroller's stall. */
  readonly healerShots: number;
  /** Holds healer shots before the stall while this returns true, e.g. while a shot could kill a healer too early. */
  readonly holdFire?: () => boolean;
  /** Stays at the cannon until then for a "shoot runner" call, and after it while runners live. */
  readonly runnerCallBy: number;
  /** The tile beside the trap the runners stack on. A "shoot runner" call means the one runner off it. */
  readonly stack: Tile;
  /** The scroller's known stall click, e.g. a called cape, which a click on the same tick lands in before it shows. */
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
 * Returns a plan that shoots the healer with the spawn order as many reds as it can before the scroller's stall. It
 * shoots while that healer is the one in line, and keeps a red loaded for the stall. Then any healer during the stall.
 *
 * @category Shooting
 */
export function shotsAtHealer(p: PlayerApi, launcher: Tile, healer: number): CannonPlan {
  return {
    healerShots: Infinity,
    holdFire: () => healerInLine(p, launcher)?.id !== healer || p.game.eggsLoaded("red") <= 1,
    runnerCallBy: 0,
    stack: launcher,
  };
}

interface CannonState {
  healersShot: number;
  runnerShot: boolean;
  runnerShots: number;
  sawStall: boolean;
  /** The id of the runner the "shoot runner" call means, taken when the call is first seen. */
  strayId: number | null;
}

function wantsRunnerShot(p: PlayerApi, state: CannonState): boolean {
  const at = runnerShotTime(p);
  return !state.runnerShot && at !== null && p.time >= at - TICK / 2;
}

// a healer shot stalls the shooter for its flight, which mustn't run into a called runner shot
function healerShotDue(p: PlayerApi, plan: CannonPlan, state: CannonState, stalled: boolean): boolean {
  const at = state.runnerShot ? null : runnerShotTime(p);
  const clear = at === null || p.time + (LONGEST_FLIGHT_TICKS + 1) * TICK <= at + TICK / 2;
  const beforeStall =
    !state.sawStall && state.healersShot < plan.healerShots && !(plan.holdFire?.() ?? false) && !keepsLastEgg(p, "red");
  return clear && healerAlive(p) && p.game.eggsLoaded("red") > 0 && (stalled || beforeStall);
}

// the healers are dead or the stall is over, and a runner call is answered or no longer due
function cannonDone(p: PlayerApi, plan: CannonPlan, state: CannonState, stalled: boolean): boolean {
  const healersDone = !healerAlive(p) || (state.sawStall && !stalled);
  // the defender calls for a runner left alive by an empty trap, so the shooters stay while any lives
  const runnersLive = p.game.runners.some(({ dying }) => !dying);
  const runnerDone = state.runnerShot || (runnerShotTime(p) === null && p.time >= plan.runnerCallBy && !runnersLive);
  return healersDone && runnerDone;
}

// waits for the stray to be the target, which it becomes once the runners on the stack are dying. A dying or gone stray
// needs no shot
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
 * Shoots from the cannon until its jobs are done. A "shoot runner" call comes first: a red at the runner from the called
 * time, or two from a lone shooter, once it is the launcher's target, with no healer shot still in flight then. Then the healer shots before the scroller's stall, and any red loaded at the healers during
 * it, stopping before it ends.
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
 * Fires reds at the nearest healer whenever the cannon holds one and a healer lives. It stops once the wave's healers
 * are dead, or the reds run out after the scroller's first stall. The last red waits for that stall (see {@link
 * keepsLastEgg}).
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

// whether the reds loaded and carried are gone, with the scroller's stall seen and over
function redsSpent(p: PlayerApi, sawStall: boolean): boolean {
  const stalled = (p.game.stallEndsOn ?? 0) > p.game.tick;
  return sawStall && !stalled && p.game.eggsLoaded("red") === 0 && p.me.count("red-egg") === 0;
}

// returns whether a click has landed in the scroller's stall since the call
function stallSeen(p: PlayerApi): () => boolean {
  let seen = false;
  return () => (seen ||= clickLandsInStall(p));
}

/**
 * Fires reds like {@link shootHealers}, and loads the reds still carried once the hopper runs empty, e.g. a 6th red that
 * didn't fit, unless the penance die soon anyway. The scroller's stall keeps the hopper's reds from running out, so a
 * reload comes after their stall. Ends once those run out too.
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
 * Opens the launcher, then fires reds until the scroller's next stall while the nearest healer is one poison won't kill
 * by the tick, e.g. the 48s, until the time comes. It leaves one egg in the hopper, which the stall keeps from running
 * out. Only one player should fire these, since each counts the spare reds when it starts. Shots wait while `hold` is
 * true.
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
    const healer = healerInLine(p, launcher);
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
