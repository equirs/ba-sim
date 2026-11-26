import type { PlayerApi, ScriptSteps } from "../core/api";
import { chebyshev, tile } from "../core/tile";
import { EAST_HOPPER } from "../tiles";
import {
  OPEN_LAUNCHER_AT,
  endsSoon,
  holdTheStand,
  LAUNCHER_STAND,
  shootDuringCape,
  shootDuringCapes,
  toTheLauncherStand,
  walkGuarded,
} from "./bad-blue";
import { groundEggs } from "./collecting";
import { heardEgg } from "./heard-calls";
import { waitOffRunnerPaths, wouldBlockRunner } from "./moving";
import { crossesDefender } from "./phasing";

// W9 bad blue, the collector's part once neither of the first two calls is blue (user).

// where the 36s and 42s lure onto the collector at their spawns, and stick on (45,42) until it moves out, while the
// healers lured on it before lose it (user)
const TRAP_TILE = tile(46, 41);
const FORTY_TWO = 7;
// the collector leaves the trap tile then, or once the healer player poisons the 42s (user)
const LEAVE_TRAP_AT = 45.0;
// how far the collector goes for a red, and until when, so the eggs are loaded by about 60.0 (user)
const RED_REACH = 4;
const REDS_UNTIL = 55.0;

/**
 * Holds the 36s and 42s on (45,42) from (46,41) until the healer player poisons the 42s, and with red called takes
 * more reds. Then it loads a single red, since the main's stall holds the count and one fires all through the cape, and
 * brings the healers it lured to the pocket on the way to the launcher. It shoots during the cape, and reloads after it
 * unless the wave is about to end, for the main's short cape.
 */
export function* playBadBlueColl(c: PlayerApi): ScriptSteps {
  yield* walkGuarded(c, TRAP_TILE);
  const fortyTwoPoisoned = () => c.game.healers.some(({ id, foodsEaten }) => id === FORTY_TWO && foodsEaten > 0);
  yield* waitOffRunnerPaths(c, () => c.time >= LEAVE_TRAP_AT || fortyTwoPoisoned());
  yield* takeReds(c);
  yield* loadOneRed(c);
  yield* toTheLauncherStand(c);
  yield* holdTheStand(c, OPEN_LAUNCHER_AT);
  yield* shootDuringCape(c);
  if (endsSoon(c) || c.me.bagEggs + c.me.count("red-egg") === 0) {
    return;
  }
  c.note("reloads after the cape");
  yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
  yield* c.waitUntil(() => c.me.bagEggs + c.me.count("red-egg") === 0 || c.me.idle);
  yield* shootDuringCapes(c);
}

function* loadOneRed(c: PlayerApi): ScriptSteps {
  if (c.me.count("red-egg") === 0 && c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
  }
  if (c.me.count("red-egg") === 0) {
    return;
  }
  const carried = c.me.count("red-egg");
  // the hopper is loaded from the stand, so the walk there keeps off the runners and the defender
  yield* walkGuarded(c, LAUNCHER_STAND);
  yield* c.send(c.clicks.loadOneEgg(EAST_HOPPER, "red-egg"));
  yield* c.waitUntil(() => c.me.count("red-egg") < carried || c.me.idle, Infinity);
}

// with red called, takes the reds near the collector while there's time, keeping off the runners' ways and the
// defender's tile (user)
function* takeReds(c: PlayerApi): ScriptSteps {
  while (heardEgg(c) === "red-egg" && c.time < REDS_UNTIL) {
    const take = groundEggs(c, "red-egg")
      .filter((at) => chebyshev(at, c.me.position) <= RED_REACH)
      .map((at) => c.clicks.take(at, "red-egg"))
      .find((click) => !wouldBlockRunner(c, [click]) && !crossesDefender(c, click));
    if (take === undefined) {
      return;
    }
    const held = c.me.bagEggs + c.me.count("red-egg");
    yield* c.send(take);
    yield* c.waitUntil(() => c.me.bagEggs + c.me.count("red-egg") > held || c.me.idle);
  }
}
