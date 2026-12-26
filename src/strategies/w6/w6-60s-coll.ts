import { collectorScript, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, waveTick } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { eggsHeld, eggsToEastCannon, loadReds, nearestEgg, pickupLandsOn, shootAtTheCannon } from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { outlivesPoison } from "ba-sim/utils/penance";
import { healerInLine } from "ba-sim/presets";
import { EAST_HOPPER, EAST_LAUNCHER, EAST_OF_TRAP, WEST_EGG_WAIT } from "ba-sim/tiles";
import { SPLASH_RADIUS } from "ba-sim/mechanics";

const SEARCH_RADIUS = 6;
// the eggs west of this stay out of the healer spawn's sight
const EAST_EDGE = 25;
// leaves the eggs in time to convert before the call changes
const LAST_PICKUP_LANDING = 45;
// the 6s and 12s, whose deaths before the 36.0 check would bring the 42s out at 36.0 and break the lures
const EARLY_HEALERS = [1, 2];
const THIRTY_SIX_CHECK = 36.0;
// the defender calls "shoot runner" by its multikill at 54.0, a tick before this
const RUNNER_CALL_BY = 54.6;
const RESERVED_REDS = 2;
const RP_HEALERS = [3, 4];
const GOAL = waveTick(60.0);

// Takes the first call's eggs that the fighters and rangers drop by the attackers, out of the healers' sight. Steps
// back to the wait tile once a healer can see the collector.
function* gatherEggs(c: CollectorApi): ScriptSteps {
  while (c.game.tick < LAST_PICKUP_LANDING) {
    const allowed = (spot: Tile) => spot.x <= EAST_EDGE && unseen(c, spot);
    const spot = nearestEgg(c, c.heard, { radius: SEARCH_RADIUS, allowed });
    if (spot === undefined || pickupLandsOn(c, spot) > LAST_PICKUP_LANDING) {
      const seen = !unseen(c, c.me.position) && !sameTile(c.me.destination ?? c.me.position, WEST_EGG_WAIT);
      yield* seen ? c.send(c.clicks.walk(WEST_EGG_WAIT)) : c.wait();
      continue;
    }
    const landsOn = pickupLandsOn(c, spot);
    const before = c.me.bagEggs + eggsHeld(c);
    yield* c.send(c.clicks.take(spot, c.heard!));
    yield* c.waitUntil(() => c.me.bagEggs + eggsHeld(c) > before || c.game.tick >= landsOn);
  }
}

// whether no healer in view can see the tile, e.g. the 12s following a runner west
function unseen(c: CollectorApi, spot: Tile): boolean {
  return c.game.healers.every(({ dying, position }) => dying || !c.game.npcCanSee(position, spot));
}

// a red hits the healer nearest the launcher, and may splash the healers within 3 tiles of it
function redCouldKillEarly(c: CollectorApi): boolean {
  if (c.time >= THIRTY_SIX_CHECK) {
    return false;
  }
  const living = c.game.healers.filter(({ dying, stunned }) => !dying && !stunned);
  const reach = ({ position }: { position: Tile }) =>
    Math.hypot(position.x - EAST_LAUNCHER.x, position.y - EAST_LAUNCHER.y);
  const target = [...living].sort((p, q) => reach(p) - reach(q))[0];
  return (
    target !== undefined &&
    living.some(
      ({ id, position }) => EARLY_HEALERS.includes(id) && chebyshev(position, target.position) <= SPLASH_RADIUS,
    )
  );
}

// With an "rp" call, reds wait for an 18s or 24s that outlives the goal on poison, e.g. one following an attacker east
// late
function savedForRps(c: CollectorApi): boolean {
  if (!heardChat(c, "rp")) {
    return false;
  }
  const late = c.game.healers
    .filter(({ id }) => RP_HEALERS.includes(id))
    .filter((h) => outlivesPoison(h, c.game.tick, GOAL));
  const inLine = healerInLine(c, EAST_LAUNCHER);
  return late.length > 0 && !late.some(({ id }) => id === inLine?.id);
}

// shoots the reds at the healers but two, which kill a stray runner on a "shoot runner" call
function* shootReds(c: CollectorApi): ScriptSteps {
  const plan = {
    healerShots: c.game.eggsLoaded("red") - RESERVED_REDS,
    holdFire: () => redCouldKillEarly(c) || savedForRps(c),
    runnerCallBy: RUNNER_CALL_BY,
    stack: EAST_OF_TRAP,
  };
  yield* shootAtTheCannon(c, EAST_LAUNCHER, plan);
}

/**
 * Runs up with the attackers and takes the first call's eggs they drop, converting them unless they're red. Then loads
 * the east hopper and shoots the healers, keeping two reds for a stray runner, and shoots during a stall.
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
    yield* shootReds(c);
  },
});
