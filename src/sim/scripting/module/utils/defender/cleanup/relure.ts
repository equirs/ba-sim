import type { DefenderApi, Food, RunnerView, ScriptSteps, Tile } from "../../../core/api";
import { chebyshev, sameTile, tile } from "../../../core/tile";
import { TWO_EAST_OF_TRAP } from "../../../tiles";
import { penanceStep } from "../../movement/moving";
import { firstFoodOrder, searchOrder } from "../../penance/food-search";
import type { TrapFood } from "./trap-food";

// how far from a stray runner the lure food goes, inside the sniff distance even after a step away
const LURE_STEP = 3;
// a runner hunts on 2 of every 10 ticks, so the lure gets a few hunts
const LURE_TICKS = 20;
// the longest the defender walks after a runner for the lure
const CHASE_TICKS = 50;
// the most steps a runner's walk to the trap food is checked for
const WALK_STEPS = 30;

/**
 * Walks up to the runner, aiming at it again each tick as it wanders, and drops a food a few tiles from it. Where it
 * can, the food goes in a zone the runner searches after the trap food's, so the runner goes straight for the trap food
 * and the lure can be bad food. Otherwise the runner eats the lure on its way, so it has to be good food. Then the
 * defender steps on toward the tile east of the trap, which keeps it off the trap food, and waits for the runner to pick
 * a food.
 */
export function* lureBack(d: DefenderApi, { sighting }: RunnerView, trapFood: TrapFood): ScriptSteps {
  const runner = () => d.game.runners.find((each) => each.sighting === sighting && !each.dying);
  let skipsLure: boolean | null = null;
  const until = d.game.tick + CHASE_TICKS;
  for (let seen = runner(); seen !== undefined && skipsLure === null && d.game.tick < until; seen = runner()) {
    const spot = lureSpot(d, seen.position, trapFood);
    if (sameTile(d.me.position, spot.at)) {
      skipsLure = spot.skipsLure;
    } else {
      yield* d.me.destination !== null && sameTile(d.me.destination, spot.at)
        ? d.wait()
        : d.send(d.clicks.walk(spot.at));
    }
  }
  if (skipsLure === null) {
    return;
  }
  const at = d.me.position;
  const call = yield* d.hearCall();
  const kind = skipsLure && !spareGoodFood(d, call, trapFood) ? d.badFood : call;
  if (d.me.count(kind) === 0) {
    yield* d.stock();
    return;
  }
  yield* d.send(...d.clicks.drop(kind), d.clicks.walk(toward(at, TWO_EAST_OF_TRAP, LURE_STEP)));
  yield* d.waitUntil(() => runner()?.target != null || runner() === undefined, LURE_TICKS);
  if (kind !== call) {
    yield* takeBack(d, at, kind);
  }
}

// whether the defender has good food left over once the trap food has one for each runner left
function spareGoodFood(d: DefenderApi, call: Food, trapFood: TrapFood): boolean {
  return d.me.count(call) > Math.max(0, d.game.runnersLeft - trapFood.goodCount());
}

// The tile to drop the lure on, one the runner sees and walks to, the defender's own if it can. A tile in a later zone
// than the trap food's sends the runner straight to the trap food, if it walks there. Otherwise the lure goes on the way
// to the trap food.
function lureSpot(d: DefenderApi, runner: Tile, trapFood: TrapFood): { at: Tile; skipsLure: boolean } {
  const near: Tile[] = [];
  for (let dx = -LURE_STEP; dx <= LURE_STEP; dx++) {
    for (let dy = -LURE_STEP; dy <= LURE_STEP; dy++) {
      near.push(tile(runner.x + dx, runner.y + dy));
    }
  }
  const seen = near.filter((at) => d.game.lineOfSight(runner, at) && walksTo(d, runner, at, 2 * LURE_STEP));
  const reaches = trapFood.goodCount() > 0 && walksTo(d, runner, trapFood.tile, WALK_STEPS);
  const order = reaches ? firstFoodOrder(d.game, runner, trapFood.tile) : null;
  const skips = order === null ? [] : seen.filter((at) => searchOrder(runner, at) > order);
  const onTheWay = toward(runner, trapFood.tile, LURE_STEP);
  const pick = (from: Tile[], to: Tile) => from.find((at) => sameTile(at, d.me.position)) ?? nearest(from, to);
  if (skips.length > 0) {
    return { at: pick(skips, d.me.position)!, skipsLure: true };
  }
  return { at: pick(seen, onTheWay) ?? onTheWay, skipsLure: false };
}

// whether a runner on the first tile reaches the second within the steps, as it walks to food
function walksTo(d: DefenderApi, from: Tile, to: Tile, steps: number): boolean {
  let at = from;
  for (let step = 0; step < steps && !sameTile(at, to); step++) {
    const next = penanceStep(d, at, to);
    if (sameTile(next, at)) {
      return false;
    }
    at = next;
  }
  return sameTile(at, to);
}

function nearest(tiles: Tile[], to: Tile): Tile | undefined {
  return [...tiles].sort((a, b) => chebyshev(a, to) - chebyshev(b, to))[0];
}

// takes back the bad food so no runner eats it later, since one that eats it walks off to the blugh row
function* takeBack(d: DefenderApi, at: Tile, kind: Food): ScriptSteps {
  if (d.game.groundAt(at).some((item) => item.kind === kind)) {
    yield* d.take(at, kind);
  }
}

// the tile up to `steps` king moves from `from` toward `to`
function toward(from: Tile, to: Tile, steps: number): Tile {
  const step = (a: number, b: number) => a + Math.sign(b - a) * Math.min(Math.abs(b - a), Math.max(0, steps));
  return tile(step(from.x, to.x), step(from.y, to.y));
}
