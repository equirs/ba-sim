import type { PlayerApi, ScriptSteps } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { EAST_HOPPER, EAST_LAUNCHER } from "../../tiles";
import {
  OPEN_LAUNCHER_AT,
  endsSoon,
  LAUNCHER_STAND,
  pullNeeded,
  shootDuringCape,
  shootDuringCapes,
  toTheLauncherStand,
  walkGuarded,
} from "./bad-blue";
import { launcherTarget } from "../cannon/cannon-cues";
import { groundEggs, HOPPER_CAP, loadReds } from "../cannon/collecting";
import { heardEgg } from "../calls/heard-calls";
import { waitOffRunnerPaths, wouldBlockRunner } from "../moving/moving";
import { crossesDefender, keepOffDefendersTile } from "../moving/phasing";

// W9 bad blue, the collector's part once neither of the first two calls is blue (user).

// where the 36s and 42s lure onto the collector at their spawns, and stick on (45,42) until it moves out, while the
// healers lured on it before lose it (user)
const TRAP_TILE = tile(46, 41);
const FORTY_TWO = 7;
// the collector leaves the trap tile then, or once the healer player poisons the 42s (user)
const LEAVE_TRAP_AT = 45.0;
// how far the collector goes for a red, and until when, so the eggs are loaded by about 60.0 (user)
const RED_REACH = 6;
const REDS_UNTIL = 55.0;
// the reds worth holding: a full hopper of 5 and 1 for the reload
const REDS_WANTED = 6;
// the ticks from a shot's click until its egg leaves the hopper's count
const SHOT_LEAVES_COUNT = 5;

/**
 * Holds the 36s and 42s on (45,42) from (46,41) until the healer player poisons the 42s, and with red called takes
 * more reds. Then it goes straight to the stand and loads its reds one at a time until it holds one, for the reload
 * after the cape. Until the cape it shoots healers with all but one of the loaded reds, which the main's stall then
 * fires all through the cape, and brings healers that come onto it north of the cannon to the pocket. It shoots during
 * the cape, and reloads after it unless the wave is about to end, for the main's short cape (user).
 */
export function* playBadBlueColl(c: PlayerApi): ScriptSteps {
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

// Loads reds one at a time from the stand until the collector holds one, or until the hopper is full. One goes in even
// when it's the last, since the cape needs a red loaded. With more than the hopper takes, they all load at once (user).
function* loadRedsButOne(c: PlayerApi): ScriptSteps {
  if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.emptyBag());
  }
  // the walk keeps off the runners and the defender
  yield* walkGuarded(c, LAUNCHER_STAND);
  const held = () => c.me.count("red-egg");
  if (held() + c.game.eggsLoaded("red") > HOPPER_CAP) {
    yield* loadReds(c, EAST_HOPPER);
    return;
  }
  while (held() > 1 || (held() === 1 && c.game.eggsLoaded("red") === 0)) {
    const carried = held();
    yield* c.send(c.clicks.loadOneEgg(EAST_HOPPER, "red-egg"));
    yield* c.waitUntil(() => held() < carried || c.me.idle, Infinity);
    // a full hopper takes no more
    if (held() === carried) {
      return;
    }
  }
}

// Until the launcher opens for the cape, shoots the healer nearest the launcher while the hopper holds 2 or more reds,
// so 1 stays for the cape, and leads healers that come onto the collector north of the cannon to the pocket (user)
function* shootEarly(c: PlayerApi): ScriptSteps {
  let shotOn = -Infinity;
  while (c.time < OPEN_LAUNCHER_AT) {
    if (pullNeeded(c)) {
      yield* toTheLauncherStand(c);
      continue;
    }
    // a shot leaves the count a few ticks later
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

// With red called, takes the reds near the collector while there's time, up to what the hopper takes and one for the
// reload, keeping off the runners' ways and the defender's tile, and waiting while they block every red (user)
function* takeReds(c: PlayerApi): ScriptSteps {
  const held = () => c.me.bagEggs + c.me.count("red-egg");
  while (heardEgg(c) === "red-egg" && c.time < REDS_UNTIL && held() < REDS_WANTED) {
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
