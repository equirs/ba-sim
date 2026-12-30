import type { CollectorApi, ScriptSteps } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { EAST_CANNON, EAST_HOPPER, EAST_LAUNCHER } from "../../tiles";
import {
  OPEN_LAUNCHER_AT,
  endsSoon,
  pullNeeded,
  shootDuringCape,
  shootDuringCapes,
  toTheLauncherStand,
  walkGuarded,
} from "./bad-blue";
import { lureDue, lureTheEighth, needsLure } from "./eighth-lure";
import { launcherTarget } from "../../utils/cannon/launcher-target";
import { groundEggs, loadReds } from "../../utils/cannon/collecting";
import { waitOffRunnerPaths, wouldBlockRunner } from "../../utils/movement/moving";
import { crossesDefender, keepOffDefendersTile } from "../../utils/movement/phasing";
import { HOPPER_CAP } from "../../mechanics";

// W9 bad blue: coll's part once neither of the first two calls is blue.

// 36s and 42s lure on you here and get stuck on (45,42) until you move out. healers you had before lose you
const TRAP_TILE = tile(46, 41);
const FORTY_TWO = 7;
// leave here, or as soon as healer poisons the 42s
const LEAVE_TRAP_AT = 45.0;

/**
 * Hold the 36s and 42s on (45,42) from (46,41) until healer poisons the 42s. Grab more reds if red is called.
 * Go to the stand, load all but one red and save it for a reload. Shoot healers until the cape but keep 1 loaded. If a
 * healer comes at you north of the cannon, lead it to the pocket.
 * Shoot during the cape. Reload after for main's short cape, unless the wave is about to end.
 */
export function* playBadBlueColl(c: CollectorApi): ScriptSteps {
  yield* walkGuarded(c, TRAP_TILE);
  const fortyTwoPoisoned = () => c.game.healers.some(({ id, foodsEaten }) => id === FORTY_TWO && foodsEaten > 0);
  yield* waitOffRunnerPaths(c, () => c.time >= LEAVE_TRAP_AT || fortyTwoPoisoned());
  yield* takeReds(c);
  yield* loadRedsButOne(c);
  yield* shootEarly(c);
  yield* shootDuringCape(c);
  if (endsSoon(c) || c.me.bagEggs + c.me.count("red-egg") === 0) {
    return;
  }
  c.note("reloads after the cape");
  yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
  yield* c.waitUntil(() => c.me.bagEggs + c.me.count("red-egg") === 0 || c.me.idle);
  yield* shootDuringCapes(c);
}

// how far to go for a red, and until when, so you're loaded by about 60.0
const RED_REACH = 6;
const REDS_UNTIL = 55.0;
// 5 for the hopper, 1 for the reload
const REDS_WANTED = 6;

// If red is called, grab reds near you while there's time. Stay out of runner paths and off the def's tile, wait if
// they're in the way of every red.
function* takeReds(c: CollectorApi): ScriptSteps {
  const held = () => c.me.bagEggs + c.me.count("red-egg");
  while (c.heard === "red-egg" && c.time < REDS_UNTIL && held() < REDS_WANTED) {
    const near = groundEggs(c, "red-egg").filter((at) => chebyshev(at, c.me.position) <= RED_REACH);
    if (near.length === 0) {
      return;
    }
    const take = near
      .map((at) => c.clicks.take(at, "red-egg"))
      .find(
        (click) =>
          !wouldBlockRunner(c, [click]) && !crossesDefender(c, click) && keepOffDefendersTile(c, click) === click,
      );
    if (take === undefined) {
      yield* c.wait();
      continue;
    }
    const before = held();
    yield* c.send(take);
    yield* c.waitUntil(() => held() > before || c.me.idle);
  }
}

// Load reds one at a time until you have one left or the hopper is full. If you only have one, load it anyway, you need
// one in for the cape. If you have more than the hopper takes, load them all at once.
function* loadRedsButOne(c: CollectorApi): ScriptSteps {
  if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
  }
  // path around runners and def
  yield* walkGuarded(c, EAST_CANNON);
  const held = () => c.me.count("red-egg");
  if (held() + c.game.eggsLoaded("red") > HOPPER_CAP) {
    yield* loadReds(c, EAST_HOPPER);
    return;
  }
  while (held() > 1 || (held() === 1 && c.game.eggsLoaded("red") === 0)) {
    const carried = held();
    yield* c.send(c.clicks.loadOneEgg(EAST_HOPPER, "red-egg"));
    yield* c.waitUntil(() => held() < carried || c.me.idle, Infinity);
    // hopper is full
    if (held() === carried) {
      return;
    }
  }
}

// ticks from clicking until the egg leaves the hopper's count
const SHOT_LEAVES_COUNT = 5;

// Until it's time to open the launcher for the cape, shoot the nearest healer while there are 2+ reds loaded. If a
// healer comes at you north of the cannon, lead it to the pocket. If main calls for a lure, take the 8th to the north side
// first.
function* shootEarly(c: CollectorApi): ScriptSteps {
  let shotOn = -Infinity;
  while (c.time < OPEN_LAUNCHER_AT || needsLure(c)) {
    if (lureDue(c)) {
      yield* lureTheEighth(c);
      yield* toTheLauncherStand(c);
      continue;
    }
    if (pullNeeded(c)) {
      yield* toTheLauncherStand(c);
      continue;
    }
    // count updates a few ticks after a shot
    const counted = c.game.tick >= shotOn + SHOT_LEAVES_COUNT;
    const spare = counted && c.game.eggsLoaded("red") >= 2 && launcherTarget(c, EAST_LAUNCHER) !== undefined;
    if (!spare) {
      yield* c.wait();
      continue;
    }
    shotOn = c.game.tick;
    yield* c.shoot(EAST_LAUNCHER, "red", "healer");
  }
}
