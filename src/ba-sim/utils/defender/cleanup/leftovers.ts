import type { DefenderApi, RunnerView, ScriptSteps, Tile } from "../../../core/api";
import { chebyshev, sameTile } from "../../../core/tile";
import { EAST_LOGS, NORTH_OF_TRAP, SHIR_MAINSTACK, TWO_EAST_OF_TRAP } from "../../../tiles";
import {
  EscapeWatch,
  fetchAhead,
  fetchDue,
  isStuck,
  RECOVERY_TICKS,
  stuckSince,
  unstick,
  within,
  type LeftoverTiles,
} from "./leftover-prep";
import { foodsAt } from "./foods";
import { grabLogs } from "./logs";
import { lureBack } from "./relure";
import { TrapFood } from "./trap-food";
import { LEVEL_1_HUNT_RANGE } from "../../../mechanics";

export { grabLogs } from "./logs";
export { type LeftoverTiles } from "./leftover-prep";

// runners go for food this close at any defender level
const HUNT_RANGE = LEVEL_1_HUNT_RANGE;
const DEFAULT_TILES: LeftoverTiles = { logs: EAST_LOGS, mainstack: SHIR_MAINSTACK, trapFood: NORTH_OF_TRAP };
const MAINSTACK_FOOD = 2;
// how long the defender waits beside the trap before checking on the runners again
const READY_TICKS = 10;

// what a cleanup keeps track of
interface Cleanup {
  readonly tiles: LeftoverTiles;
  readonly food: TrapFood;
  readonly watch: EscapeWatch;
}

/**
 * Repairs the east trap once it has no charges, fetching logs first from the tile if needed.
 *
 * @category Leftover runners
 */
export function* repairIfBroken(d: DefenderApi, logs: Tile = EAST_LOGS): ScriptSteps {
  if (d.game.traps.east.charges > 0) {
    return;
  }
  if (d.me.count("logs") === 0) {
    yield* grabLogs(d, logs);
  }
  yield* d.repair();
  d.note(d.game.traps.east.charges > 0 ? "repaired the trap" : "couldn't repair the trap");
}

/**
 * Repairs the east trap and keeps it fed while runners are left, e.g. after a crash or when a multikill breaks the trap
 * before every runner dies. Tops up the trap food first, then lures back runners that wandered out of its reach, one
 * food at a time. Runners far to the south are left to escape. For those and runners out of view, the defender prepares
 * the trap food, the mainstack and its own food for a respawn. Any tiles left out use the defaults.
 *
 * @category Leftover runners
 */
export function* killLeftoverRunners(d: DefenderApi, tiles: Partial<LeftoverTiles> = {}): ScriptSteps {
  const t = { ...DEFAULT_TILES, ...tiles };
  const c: Cleanup = { tiles: t, food: new TrapFood(d, t.trapFood), watch: new EscapeWatch(d) };
  const { food, watch } = c;
  let lastStray: Tile | null = null;
  const start = d.game.tick;
  while (d.game.runnersLeft > 0) {
    watch.update();
    yield* repairIfBroken(d, t.logs);
    yield* d.hearCall();
    const stray = nearestStray(d, c);
    const living = d.game.runners.filter(({ dying }) => !dying);
    const stuck = stuckSince(d, start);
    if (stuck?.target) {
      yield* unstick(d, stuck.target, t.mainstack);
    } else if (living.every(watch.escapes)) {
      // runners out of render distance don't search for food, so go after the last one seen first
      yield* lastStray === null ? readyForRespawn(d, c) : goTo(d, lastStray);
      lastStray = null;
    } else if (food.short()) {
      yield* food.topUp(stray === undefined ? TWO_EAST_OF_TRAP : stray.position);
    } else if (stray !== undefined) {
      lastStray = stray.position;
      yield* lureBack(d, stray, food);
    } else {
      yield* waitForTheTrap(d, c);
    }
  }
}

function* goTo(d: DefenderApi, at: Tile): ScriptSteps {
  yield* sameTile(d.me.position, at) ? d.wait() : d.walkTo(at);
}

/**
 * Prepares the trap for runners that escape or are out of view to respawn. Carries enough food, plus logs if the trap
 * can't kill every runner left. Keeps called food on the mainstack and the trap food, then waits beside the trap with
 * the runner spawn in view.
 */
function* readyForRespawn(d: DefenderApi, { tiles: t, food, watch }: Cleanup): ScriptSteps {
  yield* fetchAhead(d, t);
  const call = yield* d.hearCall();
  if (foodsAt(d, t.mainstack, call) === 0) {
    yield* d.walkTo(t.mainstack);
    yield* d.drop(MAINSTACK_FOOD, call);
  }
  if (food.short()) {
    yield* food.topUp(TWO_EAST_OF_TRAP);
  }
  if (!sameTile(d.me.position, TWO_EAST_OF_TRAP)) {
    yield* d.walkTo(TWO_EAST_OF_TRAP);
  }
  const back = () => d.game.runners.some((r) => !r.dying && !watch.escapes(r));
  yield* d.waitUntil(() => back() || d.game.runnersLeft === 0 || d.game.traps.east.charges === 0, READY_TICKS);
}

// Waits for the trap food to kill. Stops if a runner strays out of its reach with none dying, or if the trap food runs
// low. Once every runner in view is walking to the trap food, fetches logs and food in the meantime.
function* waitForTheTrap(d: DefenderApi, c: Cleanup): ScriptSteps {
  const { tiles: t, food, watch } = c;
  const stranded = () => nearestStray(d, c) !== undefined && d.game.runners.every(({ dying }) => !dying);
  const done = () => d.game.runnersLeft === 0 || d.game.traps.east.charges === 0 || stranded() || food.short();
  const due = () => fetchDue(d, t.trapFood, watch);
  if (sameTile(d.me.position, food.tile)) {
    // standing on the trap food blocks the runners
    yield* d.startWalking(TWO_EAST_OF_TRAP);
  }
  yield* d.waitUntil(() => done() || due(), RECOVERY_TICKS);
  if (!done() && due()) {
    yield* fetchAhead(d, t);
    yield* d.waitUntil(done, RECOVERY_TICKS);
  }
}

// The living runner nearest to the defender that no food is drawing back, except ones that are escaping. A runner in
// reach of the mainstack's food targets the trap food from there. One near the trap food needs sight of it, which e.g.
// the east cannon can block.
function nearestStray(d: DefenderApi, { tiles: { mainstack, trapFood }, watch }: Cleanup): RunnerView | undefined {
  const call = d.heard;
  const stocked = call !== null && foodsAt(d, mainstack, call) > 0;
  const seesTrapFood = (r: RunnerView) => within(r, trapFood, HUNT_RANGE) && d.game.lineOfSight(r.position, trapFood);
  const drawn = (r: RunnerView) =>
    (r.target !== null && !isStuck(r)) || seesTrapFood(r) || (stocked && within(r, mainstack, HUNT_RANGE));
  return d.game.runners
    .filter((r) => !r.dying && !drawn(r) && !watch.escapes(r))
    .sort((a, b) => chebyshev(a.position, d.me.position) - chebyshev(b.position, d.me.position))[0];
}
