import type { DefenderApi, Food, ItemView, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { EAST_LOGS, EAST_OF_TRAP, NORTH_OF_TRAP, RUNNER_SPAWN } from "../../tiles";

// how long to wait for a dropped food to kill before dropping another
const RECOVERY_TICKS = 25;
// the longest a run to the logs takes
const LOGS_TICKS = 30;
// runners go for food this close, by the defender's level (4 or 5)
const SNIFF = 4;
// how far from a stray runner the lure food goes, inside the sniff distance even after a step away
const LURE_STEP = 3;
// a runner hunts on 2 of every 10 ticks, so the lure gets a few hunts
const LURE_TICKS = 20;
// food this close to the trap food can draw runners off it, since they take the first food in zone order
const CLEAR_RADIUS = 5;
const FOODS: readonly Food[] = ["tofu", "crackers", "worms"];

/** Takes logs from the tile, waiting for them to land, since another click on that tick would cancel them. */
export function* grabLogs(d: DefenderApi, at: Tile): ScriptSteps {
  yield* d.send(d.clicks.take(at, "logs"));
  yield* d.waitUntil(() => d.me.count("logs") > 0 || d.me.idle, LOGS_TICKS);
}

/** Repairs the east trap once it has no charges, fetching logs first from the tile if needed. */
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
 * Repairs the east trap and feeds it again while runners are left, e.g. after a crash or a multikill breaks the trap
 * before every runner dies. Runners that wandered off out of the trap food's reach get lured back first, a food at a
 * time. `logs` is where the repair's logs spawn, e.g. (30,46) on wave 10.
 */
export function* killLeftoverRunners(d: DefenderApi, logs: Tile = EAST_LOGS): ScriptSteps {
  let lastStray: Tile = RUNNER_SPAWN;
  yield* waitForTheTrap(d);
  while (d.game.runnersLeft > 0) {
    yield* repairIfBroken(d, logs);
    if (d.me.count(yield* d.hearCall()) === 0) {
      yield* d.stock();
    }
    const stray = nearestStray(d);
    if (stray !== undefined) {
      lastStray = stray.position;
      yield* lureBack(d, stray);
    } else if (d.game.runners.every(({ dying }) => dying)) {
      // runners out of render distance don't look for food, so the defender goes after them, or waits where escaped ones
      // spawn again
      yield* sameTile(d.me.position, lastStray) ? d.wait() : d.walkTo(lastStray);
      lastStray = RUNNER_SPAWN;
    } else {
      yield* clearOtherFood(d);
      yield* d.walkTo(NORTH_OF_TRAP);
      // stepping off lets the runners reach the food
      yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(EAST_OF_TRAP));
      yield* waitForTheTrap(d);
    }
  }
}

// Takes the food near the trap that isn't the call, e.g. a lure's bad food, which sends a runner that eats it away
function* clearOtherFood(d: DefenderApi): ScriptSteps {
  const call = yield* d.hearCall();
  for (let food = otherFood(d, call); food !== undefined; food = otherFood(d, call)) {
    const tick = d.game.tick;
    yield* d.take(food.tile, food.kind);
    if (d.game.tick === tick || d.game.groundAt(food.tile).some(({ kind }) => kind === food.kind)) {
      // can't reach it
      return;
    }
  }
}

function otherFood(d: DefenderApi, call: Food): ItemView | undefined {
  const near: ItemView[] = [];
  for (let dx = -CLEAR_RADIUS; dx <= CLEAR_RADIUS; dx++) {
    for (let dy = -CLEAR_RADIUS; dy <= CLEAR_RADIUS; dy++) {
      near.push(...d.game.groundAt(tile(NORTH_OF_TRAP.x + dx, NORTH_OF_TRAP.y + dy)));
    }
  }
  return near.find(({ kind }) => kind !== call && (FOODS as readonly string[]).includes(kind));
}

// waits for the trap food to kill, unless a runner strayed out of its reach with none dying
function* waitForTheTrap(d: DefenderApi): ScriptSteps {
  const stranded = () => nearestStray(d) !== undefined && d.game.runners.every(({ dying }) => !dying);
  const done = () => d.game.runnersLeft === 0 || d.game.traps.east.charges === 0 || stranded();
  yield* d.waitUntil(done, RECOVERY_TICKS);
}

// the living runner nearest the defender that the trap food is too far away to draw
function nearestStray(d: DefenderApi): RunnerView | undefined {
  return d.game.runners
    .filter(({ dying, position }) => !dying && chebyshev(position, NORTH_OF_TRAP) > SNIFF)
    .sort((a, b) => chebyshev(a.position, d.me.position) - chebyshev(b.position, d.me.position))[0];
}

/**
 * Walks up to the runner on its way back to the trap, aiming at it again each tick as it wanders, and drops a food a few
 * tiles from it. Then steps on toward the trap, out of its way, and waits for the runner to reach the food.
 */
function* lureBack(d: DefenderApi, { sighting }: RunnerView): ScriptSteps {
  const runner = () => d.game.runners.find((each) => each.sighting === sighting && !each.dying);
  for (let seen = runner(); seen !== undefined; seen = runner()) {
    if (chebyshev(seen.position, d.me.position) <= LURE_STEP) {
      break;
    }
    const to = toward(seen.position, NORTH_OF_TRAP, LURE_STEP);
    yield* d.me.destination !== null && sameTile(d.me.destination, to) ? d.wait() : d.send(d.clicks.walk(to));
  }
  if (runner() === undefined) {
    return;
  }
  const food = d.me.position;
  yield* d.send(...d.clicks.drop(yield* d.hearCall()), d.clicks.walk(toward(food, NORTH_OF_TRAP, LURE_STEP)));
  const reached = () => {
    const seen = runner();
    return seen === undefined || sameTile(seen.position, food);
  };
  yield* d.waitUntil(reached, LURE_TICKS);
}

// the tile up to `steps` king moves from `from` toward `to`
function toward(from: Tile, to: Tile, steps: number): Tile {
  const step = (a: number, b: number) => a + Math.sign(b - a) * Math.min(Math.abs(b - a), Math.max(0, steps));
  return tile(step(from.x, to.x), step(from.y, to.y));
}
