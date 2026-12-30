import { collectorScript, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, stopWhen, waveTick } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import {
  EAST_SIDE_CANNON,
  eggsHeld,
  eggsToEastCannon,
  fetchEggsForLeftovers,
  launcherTarget,
  loadReds,
  nearestEgg,
  pickupLandsOn,
  shootAtTheCannon,
} from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { outlivesPoison } from "ba-sim/utils/penance";
import { EAST_HOPPER, EAST_LAUNCHER, EAST_OF_TRAP, WEST_EGG_WAIT } from "ba-sim/tiles";
import { SPLASH_RADIUS } from "ba-sim/mechanics";

/**
 * Run up with attackers, grab first call eggs, convert if not red. Load the east hopper, shoot healers.
 * Save 2 reds for a stray runner, shoot during a stall.
 */
export default collectorScript({
  id: "w6-60s-coll",
  name: "60s coll",
  role: "collector",
  waves: [6],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* runUpWest(c, WEST_EGG_WAIT);
    yield* gatherEggs(c);
    if (c.me.bagEggs > 0) {
      yield* c.send(c.clicks.emptyBag());
    }
    yield* eggsToEastCannon(c, []);
    yield* loadReds(c, EAST_HOPPER);
    yield* stopWhen(() => c.time >= LEFTOVERS_FROM, shootReds(c));
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

// the latest multi is over by now
const LEFTOVERS_FROM = 66.0;

const SEARCH_RADIUS = 6;
// eggs west of here are out of healer spawn los
const EAST_EDGE = 25;
// leave the eggs by now to convert before the call changes
const LAST_PICKUP_LANDING = 45;

// Grab first call eggs by the attackers, out of healer los. Go back to the wait tile if a healer can see you.
function* gatherEggs(c: CollectorApi): ScriptSteps {
  while (c.game.tick < LAST_PICKUP_LANDING) {
    const allowed = (spot: Tile) => spot.x <= EAST_EDGE && unseen(c, spot);
    const spot = nearestEgg(c, c.heard, { radius: SEARCH_RADIUS, allowed });
    if (spot === undefined || pickupLandsOn(c, spot) > LAST_PICKUP_LANDING) {
      const seen = !unseen(c, c.me.position) && !sameTile(c.me.destination ?? c.me.position, WEST_EGG_WAIT);
      yield* seen ? c.startWalking(WEST_EGG_WAIT) : c.wait();
      continue;
    }
    const landsOn = pickupLandsOn(c, spot);
    const before = c.me.bagEggs + eggsHeld(c);
    yield* c.send(c.clicks.take(spot, c.heard!));
    yield* c.waitUntil(() => c.me.bagEggs + eggsHeld(c) > before || c.game.tick >= landsOn);
  }
}

// whether no visible healer can see the tile, e.g. a 12s following a runner west
function unseen(c: CollectorApi, spot: Tile): boolean {
  return c.game.healers.every(({ dying, position }) => dying || !c.game.npcCanSee(position, spot));
}

// runners from the 54.0 multi are dying, so the cannon targets a stray from here
const STACK_DIES = 55.8;
const RESERVED_REDS = 2;

// shoot healers, save 2 reds for a stray runner in case def calls "shoot runner"
function* shootReds(c: CollectorApi): ScriptSteps {
  const plan = {
    healerShots: c.game.eggsLoaded("red") - RESERVED_REDS,
    holdFire: () => redCouldKillEarly(c) || savedForRps(c),
    stackDies: STACK_DIES,
    stack: EAST_OF_TRAP,
  };
  yield* shootAtTheCannon(c, EAST_LAUNCHER, plan);
}

// if the 6s and 12s die before the 36.0 check, the 42s spawns at 36.0 and breaks the lures
const EARLY_HEALERS = [1, 2];
const THIRTY_SIX_CHECK = 36.0;

// reds splash up to 3 tiles around the healer they hit
function redCouldKillEarly(c: CollectorApi): boolean {
  if (c.time >= THIRTY_SIX_CHECK) {
    return false;
  }
  const target = launcherTarget(c, EAST_LAUNCHER);
  return (
    target !== undefined &&
    c.game.healers.some(
      ({ id, dying, position }) =>
        !dying && EARLY_HEALERS.includes(id) && chebyshev(position, target.position) <= SPLASH_RADIUS,
    )
  );
}

const RP_HEALERS = [3, 4];
const GOAL = waveTick(60.0);

// on an "rp" call, save reds for an 18s or 24s that would outlive the goal, e.g. one following an attacker east late
function savedForRps(c: CollectorApi): boolean {
  if (!heardChat(c, "rp")) {
    return false;
  }
  const late = c.game.healers
    .filter(({ id }) => RP_HEALERS.includes(id))
    .filter((h) => outlivesPoison(h, c.game.tick, GOAL));
  const target = launcherTarget(c, EAST_LAUNCHER);
  return late.length > 0 && !late.some(({ id }) => id === target?.id);
}
