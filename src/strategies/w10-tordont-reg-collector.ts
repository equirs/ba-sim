import { chebyshev, teammateScript, tile, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import { clickLandsInStall, healersOut, heardEgg, reserveFollows, shootDuringStall } from "ba-sim/strats";
import { WEST_HOPPER, WEST_LAUNCHER } from "ba-sim/tiles";

const WEST_RUN = tile(15, 33);
// with the attackers, out of the healers' sight
const EGG_WAIT = tile(15, 44);
// the last pickup lands before the first call changes at 30.6, when uncalled eggs explode
const LAST_PICKUP_LANDING = 50;
const FIRST_CALL_CHANGE = 30.6;
const SEARCH_RADIUS = 6;
// the eggs west of this stay out of the healers' sight
const EAST_EDGE = 20;
const EGG_ITEMS = ["red-egg", "green-egg", "blue-egg"] as const;
// a healer this close to the launcher has been brought to the cannon
const AT_THE_CANNON = 8;
const SIXTY_SECOND = 7;
// after the 60s's spawn check, by which it is late
const LATE_SIXTY = 60.6;
// by the cannon, in sight of the healer spawn
const LATE_LURE = tile(24, 35);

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

// takes the first call's eggs that the fighters and rangers drop by the attackers, until the call changes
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
    const before = c.me.count("red-egg") + c.me.count("green-egg") + c.me.count("blue-egg");
    const blue = c.me.count("blue-egg");
    yield* c.send(c.clicks.convertEggs());
    yield* c.waitUntil(() => c.me.count("blue-egg") < blue || c.me.count("green-egg") === 0 || inInventory(c) < before);
  }
}

function healerAtTheCannon(c: PlayerApi): boolean {
  return c.game.healers.some(({ dying, position }) => !dying && chebyshev(position, WEST_LAUNCHER) <= AT_THE_CANNON);
}

// a 60s that spawns late needs someone in the spawn's sight, which is the collector if a reserve follows the defender
function lateSixtyNeedsLure(c: PlayerApi): boolean {
  return c.time >= LATE_SIXTY && healersOut(c) < SIXTY_SECOND && reserveFollows(c, "defender");
}

function* lureLateSixty(c: PlayerApi): ScriptSteps {
  yield* c.walkTo(LATE_LURE);
  yield* c.waitUntil(() => healersOut(c) >= SIXTY_SECOND || !reserveFollows(c, "defender"));
  yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
}

// keeps one red loaded for the stall to hold, and shoots the rest at the healers brought to the cannon
function* shootExcessReds(c: PlayerApi): ScriptSteps {
  while (!clickLandsInStall(c)) {
    if (lateSixtyNeedsLure(c)) {
      yield* lureLateSixty(c);
    } else if (c.game.eggsLoaded("red") > 1 && healerAtTheCannon(c)) {
      yield* c.shoot(WEST_LAUNCHER, "red", "healer");
    } else {
      yield* c.wait();
    }
  }
}

/**
 * Takes the first call's eggs with the attackers, then converts them to red after the call changes, loads them, and
 * shoots the spare ones at the healers brought to the cannon. During the main's stall it dupes reds.
 */
export default teammateScript({
  id: "w10-tordont-reg-collector",
  name: "Tordont reg collector",
  role: "collector",
  waves: [10],
  *run(c) {
    c.keepCalling();
    yield* c.walkTo(WEST_RUN);
    yield* c.send(c.clicks.walk(EGG_WAIT));
    yield* gatherEggs(c);
    if (c.me.bagEggs > 0) {
      yield* c.send(c.clicks.emptyBag());
    }
    yield* c.waitUntilTime(FIRST_CALL_CHANGE);
    yield* convertToRed(c);
    if (c.me.count("red-egg") > 0) {
      // the hopper takes 5 of a color, so spares stay in the inventory
      const reds = c.me.count("red-egg");
      yield* c.send(c.clicks.loadHopper(WEST_HOPPER));
      yield* c.waitUntil(() => c.me.count("red-egg") < reds);
    }
    yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootExcessReds(c);
    yield* shootDuringStall(c, WEST_LAUNCHER);
  },
});
