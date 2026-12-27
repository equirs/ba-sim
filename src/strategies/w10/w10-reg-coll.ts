import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import { chebyshev } from "ba-sim/utils/basics";
import {
  clickLandsInStall,
  nearestEgg,
  pickupLandsOn,
  shootDuringStall,
  WEST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { reserveFollows } from "ba-sim/presets";
import { WEST_HOPPER, WEST_LAUNCHER } from "ba-sim/tiles";
import { WEST_EGG_WAIT } from "ba-sim/tiles/w10";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";

const WEST_RUN = tile(15, 33);

/**
 * Grab first call eggs with attackers, convert to red after the call changes and load. Shoot spares at healers once
 * they're at the cannon, dupe reds during main's stall.
 */
export default collectorScript({
  id: "w10-reg-coll",
  name: "Reg coll",
  role: "collector",
  waves: [10],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.walkTo(WEST_RUN);
    yield* c.startWalking(WEST_EGG_WAIT);
    yield* gatherEggs(c);
    if (c.me.bagEggs > 0) {
      yield* c.send(c.clicks.emptyBag());
    }
    yield* c.waitUntilTime(FIRST_CALL_CHANGE);
    yield* convertToRed(c);
    if (c.me.count("red-egg") > 0) {
      // hopper only takes 5 of a color, keep spares in your inventory
      const reds = c.me.count("red-egg");
      yield* c.send(c.clicks.loadHopper(WEST_HOPPER));
      yield* c.waitUntil(() => c.me.count("red-egg") < reds);
    }
    yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootExcessReds(c);
    yield* shootDuringStall(c, WEST_LAUNCHER);
    yield* fetchEggsForLeftovers(c, WEST_SIDE_CANNON);
  },
});

// last pickup must land before the call changes at 30.6, eggs explode after
const LAST_PICKUP_LANDING = 50;
const SEARCH_RADIUS = 6;
// eggs west of here are out of healer los
const EAST_EDGE = 20;

// grab first call eggs by the attackers until the call changes
function* gatherEggs(c: CollectorApi): ScriptSteps {
  while (c.game.tick < LAST_PICKUP_LANDING) {
    const spot = nearestEgg(c, c.heard, { radius: SEARCH_RADIUS, allowed: (spot) => spot.x <= EAST_EDGE });
    if (spot === undefined || pickupLandsOn(c, spot) > LAST_PICKUP_LANDING) {
      yield* c.wait();
      continue;
    }
    const landsOn = pickupLandsOn(c, spot);
    const before = c.me.bagEggs + inInventory(c);
    yield* c.send(c.clicks.take(spot, c.heard!));
    yield* c.waitUntil(() => c.me.bagEggs + inInventory(c) > before || c.game.tick >= landsOn);
  }
}

const EGG_ITEMS = ["red-egg", "green-egg", "blue-egg"] as const;

function inInventory(c: CollectorApi): number {
  return EGG_ITEMS.reduce((sum, egg) => sum + c.me.count(egg), 0);
}

// blues have to convert twice
function* convertToRed(c: CollectorApi): ScriptSteps {
  while (c.me.count("blue-egg") + c.me.count("green-egg") > 0) {
    const before = c.me.count("red-egg") + c.me.count("green-egg") + c.me.count("blue-egg");
    const blue = c.me.count("blue-egg");
    yield* c.send(c.clicks.convertEggs());
    yield* c.waitUntil(() => c.me.count("blue-egg") < blue || c.me.count("green-egg") === 0 || inInventory(c) < before);
  }
}

// keep one red loaded for the stall, shoot the rest at healers by the cannon
function* shootExcessReds(c: CollectorApi): ScriptSteps {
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

const SIXTY_SECOND = 7;
// 60s is late if it isn't out by now
const LATE_SIXTY = 60.6;

// a late 60s needs someone in its los. you do it if a reserve is already on def
function lateSixtyNeedsLure(c: CollectorApi): boolean {
  return c.time >= LATE_SIXTY && c.game.healersOut < SIXTY_SECOND && reserveFollows(c, "defender");
}

// by the cannon, in healer spawn los
const LATE_LURE = tile(24, 35);

function* lureLateSixty(c: CollectorApi): ScriptSteps {
  yield* c.walkTo(LATE_LURE);
  yield* c.waitUntil(() => c.game.healersOut >= SIXTY_SECOND || !reserveFollows(c, "defender"));
  yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
}

// a healer this close to the launcher counts as being at the cannon
const AT_THE_CANNON = 8;

function healerAtTheCannon(c: CollectorApi): boolean {
  return c.game.healers.some(({ dying, position }) => !dying && chebyshev(position, WEST_LAUNCHER) <= AT_THE_CANNON);
}
