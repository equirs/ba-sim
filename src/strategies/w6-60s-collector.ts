import { chebyshev, teammateScript, tile, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import { heardEgg, shootAtTheCannon } from "ba-sim/strats";
import {
  COLLECTOR_CONVERTER,
  EAST_HOPPER,
  EAST_LAUNCHER,
  HIDDEN_RUN,
  NEXT_TO_TRAP,
  RUN_UP_WEST_START,
} from "ba-sim/tiles";

// with the attackers, out of the healers' sight
const EGG_WAIT = tile(19, 45);
const SEARCH_RADIUS = 6;
// the eggs west of this stay out of the healers' sight
const EAST_EDGE = 25;
const EGG_ITEMS = ["red-egg", "green-egg", "blue-egg"] as const;
// leaves the eggs in time to convert before the call changes, as the recording does
const LAST_PICKUP_LANDING = 45;
// north of the cannon, from where the way down to the hopper stays out of the healer spawn's sight
const EAST_CANNON_APPROACH = tile(37, 29);
// beside the converter
const AT_CONVERTER = tile(COLLECTOR_CONVERTER.x, COLLECTOR_CONVERTER.y + 1);
// the 6s and 12s, whose deaths before the 36.0 check would bring the 42s out at 36.0 and break the lures (user)
const EARLY_HEALERS = [1, 2];
const THIRTY_SIX_CHECK = 36.0;
const SPLASH_RADIUS = 3;
// the defender calls "shoot runner" by its multikill at 54.0, a tick before this
const RUNNER_CALL_BY = 54.6;
const RESERVED_REDS = 2;

function inInventory(c: PlayerApi): number {
  return EGG_ITEMS.reduce((sum, egg) => sum + c.me.count(egg), 0);
}

// the tick a pickup clicked now lands, a tick after the player arrives at 2 tiles a tick
function pickupLandsOn(c: PlayerApi, spot: Tile): number {
  return c.game.tick + Math.ceil(chebyshev(c.me.position, spot) / 2) + 1;
}

function nearestCalledEgg(c: PlayerApi): Tile | undefined {
  const { x, y } = c.me.position;
  const spots: Tile[] = [];
  for (let dx = -SEARCH_RADIUS; dx <= SEARCH_RADIUS; dx++) {
    for (let dy = -SEARCH_RADIUS; dy <= SEARCH_RADIUS; dy++) {
      const spot = tile(x + dx, y + dy);
      if (spot.x <= EAST_EDGE && c.game.groundAt(spot).some(({ kind }) => kind === heardEgg(c))) {
        spots.push(spot);
      }
    }
  }
  return spots.sort((p, q) => chebyshev(p, c.me.position) - chebyshev(q, c.me.position))[0];
}

// takes the first call's eggs that the fighters and rangers drop by the attackers
function* gatherEggs(c: PlayerApi): ScriptSteps {
  while (c.game.tick < LAST_PICKUP_LANDING) {
    const spot = nearestCalledEgg(c);
    if (spot === undefined || pickupLandsOn(c, spot) > LAST_PICKUP_LANDING) {
      yield* c.wait();
      continue;
    }
    const landsOn = pickupLandsOn(c, spot);
    const before = c.me.bagEggs + inInventory(c);
    yield* c.send(c.clicks.take(spot, heardEgg(c)!));
    yield* c.waitUntil(() => c.me.bagEggs + inInventory(c) > before || c.game.tick >= landsOn);
  }
}

// blue converts to green and green to red, so blue takes two rounds
function* convertToRed(c: PlayerApi): ScriptSteps {
  while (c.me.count("blue-egg") + c.me.count("green-egg") > 0) {
    const before = inInventory(c);
    const blue = c.me.count("blue-egg");
    yield* c.send(c.clicks.convertEggs());
    yield* c.waitUntil(() => c.me.count("blue-egg") < blue || c.me.count("green-egg") === 0 || inInventory(c) < before);
  }
}

function* loadReds(c: PlayerApi): ScriptSteps {
  const reds = c.me.count("red-egg");
  if (reds === 0) {
    return;
  }
  yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
  yield* c.waitUntil(() => c.me.count("red-egg") < reds);
}

// a red hits the healer nearest the launcher, and may splash the healers within 3 tiles of it
function redCouldKillEarly(c: PlayerApi): boolean {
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

// shoots the reds at the healers but two, which kill a stray runner on a "shoot runner" call
function* shootReds(c: PlayerApi): ScriptSteps {
  const plan = {
    healerShots: c.game.eggsLoaded("red") - RESERVED_REDS,
    holdFire: () => redCouldKillEarly(c),
    runnerCallBy: RUNNER_CALL_BY,
    stack: NEXT_TO_TRAP,
  };
  yield* shootAtTheCannon(c, EAST_LAUNCHER, plan);
}

/**
 * Runs up with the attackers and takes the first call's eggs they drop, converts them to red unless they are red, loads
 * the east hopper and shoots the reds at the healers, keeping two for a stray runner, then shoots during a stall.
 */
export default teammateScript({
  id: "w6-60s-collector",
  name: "60s collector",
  role: "collector",
  waves: [6],
  *run(c) {
    c.keepCalling();
    yield* c.walkTo(RUN_UP_WEST_START);
    yield* c.send(c.clicks.walk(EGG_WAIT));
    yield* gatherEggs(c);
    if (c.me.bagEggs > 0) {
      yield* c.send(c.clicks.emptyBag());
    }
    if (c.me.count("blue-egg") + c.me.count("green-egg") > 0) {
      yield* c.walkTo(AT_CONVERTER);
      yield* convertToRed(c);
    } else {
      yield* c.walkTo(HIDDEN_RUN);
      yield* c.walkTo(EAST_CANNON_APPROACH);
    }
    yield* loadReds(c);
    yield* shootReds(c);
  },
});
