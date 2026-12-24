import { collectorScript, tile, type ItemKind, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { TICK, eachTick } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { redStep, takeEggs, toEastLauncher, type RedPlan } from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { livingHealer, luredOntoRole } from "ba-sim/utils/penance";
import { healerOnMe, nearsEastCannonWall, holdsForRezonedRp, redTargets, type RedTargets } from "ba-sim/presets";
import { EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT } from "ba-sim/tiles";

// at least 4 reds, and more while time allows, up to the 5 the cannon holds, which won't need a reload
const CANNON_HOLDS = 5;
// the collector stays out of the healer spawn's sight until the 24s spawns, then may go straight to the cannon
const FREE_TO_LEAVE = 24.0;
// the latest a red pickup starts and still loads the cannon well before the 36s arrives
const GIVE_UP_ON_REDS = 27.0;
// the latest greens or blues leave and still convert and load in time
const LEAVE_TO_CONVERT = 21.0;
// down the west side, out of the healer spawn's sight, on the way to the converter
const WEST_SIDE_SOUTH = tile(22, 28);
// the bag is emptied this many ticks before the converter, since an egg taken after the empty stays in the bag
const EMPTY_BAG_TICKS_OUT = 3;
// where the collector waits for the 36s healer, out of the healer spawn's sight
const NORTH_EAST_OF_CANNON = tile(43, 30);
const OPEN_LAUNCHER = 36.0;
const THIRTY_SIX_SECOND = 5;
// 1 red for the 18s or 24s, and 1 left loaded for the shots during the main's cape, which keeps the egg count
const FIFTY_ONE_REDS = 2;

// A 51.0 is possible with enough reds loaded and the 36s on the collector or another player but the healer. The main
// and healer react to it. The main's cape then moves the check to 51.0. The defender calls it for a 36s on them, since
// only they know whether their multikill waits until 42.0, which makes it a 54.
function fiftyOnePossible(c: CollectorApi): boolean {
  const healer = livingHealer(c, THIRTY_SIX_SECOND);
  const onRole = (role: "healer" | "defender") => healer !== undefined && luredOntoRole(c, healer, role);
  const offTheHealer = healer?.target?.kind === "player" && !onRole("healer") && !onRole("defender");
  return (healerOnMe(c, THIRTY_SIX_SECOND) || offTheHealer) && c.game.eggsLoaded("red") >= FIFTY_ONE_REDS;
}

// first call eggs only from tiles the healer spawn can't see
function outOfSpawnSight(c: CollectorApi): (spot: Tile) => boolean {
  return (spot) => !c.game.healerSpawnCanSee(spot);
}

function* loadTheHopper(c: CollectorApi): ScriptSteps {
  yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
  yield* c.send(c.clicks.emptyBag(), ...c.clicks.again());
  yield* c.waitUntil(() => c.me.idle, Infinity);
}

// reds from the first call, then straight to the hopper once the 24s is out
function* firstCallReds(c: CollectorApi): ScriptSteps {
  yield* takeEggs(c, CANNON_HOLDS, () => c.time >= GIVE_UP_ON_REDS - TICK / 2, outOfSpawnSight(c));
  yield* c.waitUntilTime(FREE_TO_LEAVE);
  yield* loadTheHopper(c);
}

// waits for the converter to turn the eggs of one color into the next, or lose them all
function* converted(c: CollectorApi, from: ItemKind, to: ItemKind): ScriptSteps {
  yield* c.waitUntil(() => c.me.count(to) > 0 || (c.me.idle && c.me.count(from) === 0), Infinity);
}

// Greens or blues from the first call, converted into reds by a way out of the healer spawn's sight. Blues convert
// twice, into greens and then reds. Each pass converts every egg held, so each holds one color.
function* convertedEggs(c: CollectorApi): ScriptSteps {
  const color = yield* c.hearCall();
  yield* takeEggs(c, CANNON_HOLDS, () => c.time >= LEAVE_TO_CONVERT - TICK / 2, outOfSpawnSight(c));
  yield* c.walkTo(WEST_SIDE_SOUTH);
  yield* c.send(c.clicks.convertEggs());
  yield* c.waitUntil(() => c.ticksToArrive() <= EMPTY_BAG_TICKS_OUT, Infinity);
  yield* c.send(c.clicks.emptyBag(), ...c.clicks.again());
  if (color === "blue-egg") {
    yield* converted(c, "blue-egg", "green-egg");
    if (c.me.count("green-egg") > 0) {
      yield* c.send(c.clicks.convertEggs());
    }
  }
  yield* converted(c, "green-egg", "red-egg");
  if (c.me.count("red-egg") > 0) {
    yield* c.waitUntilTime(FREE_TO_LEAVE);
    yield* loadTheHopper(c);
  }
}

// the 36s on the collector with enough reds loaded, unless the defender called it first
function callFiftyOne(c: CollectorApi): void {
  if (!heardFiftyOne(c) && fiftyOnePossible(c)) {
    c.chat("51p");
  }
}

// 2 reds saved for the 36s as it reaches the cannon, or 1 after a 51p, left loaded for the shots during the main's
// cape. Spares go at the 18s or 24s whenever the launcher would hit one, which can't hurt even without a 51p.
function heardFiftyOne(p: CollectorApi): boolean {
  return heardChat(p, "51p");
}

// a shooter on the stand also holds for a teammate rezoning an rp
function redPlan(c: CollectorApi, seen?: RedTargets): RedPlan {
  const plan = {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(c) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(c, THIRTY_SIX_SECOND),
  };
  return seen === undefined ? plan : { ...plan, hold: () => holdsForRezonedRp(c, plan, seen) };
}

// shoots the reds from the launcher from 36.0
function* shootReds(c: CollectorApi): ScriptSteps {
  yield* c.waitUntilTime(OPEN_LAUNCHER);
  yield* toEastLauncher(c, redPlan(c));
  const seen = redTargets();
  while (c.game.eggsLoaded("red") > 0 && c.game.healers.some(({ dying }) => !dying)) {
    yield* redStep(c, EAST_LAUNCHER, redPlan(c, seen));
  }
}

function* collect(c: CollectorApi): ScriptSteps {
  yield* runUpWest(c, WEST_EGG_WAIT);
  const methods = { "red-egg": firstCallReds, "green-egg": convertedEggs, "blue-egg": convertedEggs };
  yield* methods[yield* c.hearCall()](c);
  yield* c.send(c.clicks.walk(NORTH_EAST_OF_CANNON));
  yield* shootReds(c);
}

/**
 * Runs up the west side and takes 4 or 5 reds by the ranger spawn, out of the healer spawn's sight, then loads the
 * east hopper once the 24s is out. Greens or blues of the first call are converted into reds instead. Then waits north-east of the cannon for the 36s, shoots spare reds at the 18s and 24s from 36.0, and saves 2 for
 * the 36s as it reaches the platform.
 */
export default collectorScript({
  id: "w5-54s-coll",
  name: "54s coll",
  role: "collector",
  waves: [5],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* eachTick(() => callFiftyOne(c), collect(c));
  },
});
