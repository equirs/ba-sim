import { collectorScript, tile, type ItemKind, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { TICK, eachTick } from "ba-sim/utils/basics";
import { heardChat } from "ba-sim/utils/calls";
import { redStep, takeEggs, toEastLauncher, type RedPlan } from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { livingHealer, luredOntoRole, luredTo } from "ba-sim/utils/penance";
import { healerOnMe, nearsEastCannonWall, holdsForRezonedRp, redTargets, type RedTargets } from "ba-sim/presets";
import { EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT } from "ba-sim/tiles";
import { HOPPER_CAP } from "ba-sim/mechanics";

/**
 * Run up west side, grab 4-5 reds by the ranger spawn (convert if not red). Load east hopper once the 24s is out.
 * Lure the 36s from ne of cannon, shoot spare reds at the 18s and 24s from 36.0, save 2 for the 36s.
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

// wait here for the 36s, out of healer spawn los
const NORTH_EAST_OF_CANNON = tile(43, 30);

function* collect(c: CollectorApi): ScriptSteps {
  yield* runUpWest(c, WEST_EGG_WAIT);
  const methods = { "red-egg": firstCallReds, "green-egg": convertedEggs, "blue-egg": convertedEggs };
  yield* methods[yield* c.hearCall()](c);
  yield* c.startWalking(NORTH_EAST_OF_CANNON);
  yield* shootReds(c);
}

// stay out of healer spawn los until the 24s spawns, then go straight to the cannon
const FREE_TO_LEAVE = 24.0;
// latest red pickup that still loads well before the 36s arrives
const GIVE_UP_ON_REDS = 27.0;

// grab first call reds, load once the 24s is out
function* firstCallReds(c: CollectorApi): ScriptSteps {
  yield* takeEggs(c, HOPPER_CAP, () => c.time >= GIVE_UP_ON_REDS - TICK / 2, outOfSpawnSight(c));
  yield* c.waitUntilTime(FREE_TO_LEAVE);
  yield* loadTheHopper(c);
}

// only grab first call eggs from tiles outside healer spawn los
function outOfSpawnSight(c: CollectorApi): (spot: Tile) => boolean {
  return (spot) => !c.game.healerSpawnCanSee(spot);
}

function* loadTheHopper(c: CollectorApi): ScriptSteps {
  yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
  yield* c.send(c.clicks.emptyBag(), ...c.clicks.again());
  yield* c.waitUntil(() => c.me.idle, Infinity);
}

// latest you can leave and still convert greens/blues and load in time
const LEAVE_TO_CONVERT = 21.0;
// go down the west side to the converter, avoids healer spawn los
const WEST_SIDE_SOUTH = tile(22, 28);
// empty the bag this many ticks before the converter, any eggs taken after stay in the bag
const EMPTY_BAG_TICKS_OUT = 3;

// Convert first call greens/blues into reds, staying out of healer spawn los. Blues have to convert twice. Every egg
// you hold converts, so only hold one color.
function* convertedEggs(c: CollectorApi): ScriptSteps {
  const color = yield* c.hearCall();
  yield* takeEggs(c, HOPPER_CAP, () => c.time >= LEAVE_TO_CONVERT - TICK / 2, outOfSpawnSight(c));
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

// wait for the eggs to convert to the next color, or blow up
function* converted(c: CollectorApi, from: ItemKind, to: ItemKind): ScriptSteps {
  yield* c.waitUntil(() => c.me.count(to) > 0 || (c.me.idle && c.me.count(from) === 0), Infinity);
}

const OPEN_LAUNCHER = 36.0;

// shoot reds from 36.0
function* shootReds(c: CollectorApi): ScriptSteps {
  yield* c.waitUntilTime(OPEN_LAUNCHER);
  yield* toEastLauncher(c, redPlan(c));
  const seen = redTargets();
  while (c.game.eggsLoaded("red") > 0 && c.game.healers.some(({ dying }) => !dying)) {
    yield* redStep(c, EAST_LAUNCHER, redPlan(c, seen));
  }
}

const THIRTY_SIX_SECOND = 5;

// also hold reds if a teammate is rezoning an rp
function redPlan(c: CollectorApi, seen?: RedTargets): RedPlan {
  const plan = {
    savedFor: THIRTY_SIX_SECOND,
    saved: heardFiftyOne(c) ? 1 : 2,
    spareAt: [3, 4],
    cue: () => nearsEastCannonWall(c, THIRTY_SIX_SECOND),
  };
  return seen === undefined ? plan : { ...plan, hold: () => holdsForRezonedRp(c, plan, seen) };
}

// Save 2 reds for the 36s, or 1 after a 51p, to shoot during the main's cape. Shoot any spares at the 18s or 24s.
function heardFiftyOne(p: CollectorApi): boolean {
  return heardChat(p, "51p");
}

// 36s is on you with enough reds loaded, unless def called it first
function callFiftyOne(c: CollectorApi): void {
  if (!heardFiftyOne(c) && fiftyOnePossible(c)) {
    c.chat("51p");
  }
}

// 1 for the 18s or 24s, 1 stays loaded to shoot during the main's cape
const FIFTY_ONE_REDS = 2;

// 51.0 is possible with enough reds if the 36s lures on anyone but the healer. Main and healer react to the call,
// main's cape moves the check to 51.0. If it's on the def, they make the call since it depends on their multi.
function fiftyOnePossible(c: CollectorApi): boolean {
  const healer = livingHealer(c, THIRTY_SIX_SECOND);
  const onRole = (role: "healer" | "defender") => healer !== undefined && luredOntoRole(c, healer, role);
  const lured = healer !== undefined && luredTo(c, healer) !== null;
  const offTheHealer = lured && !onRole("healer") && !onRole("defender");
  return (healerOnMe(c, THIRTY_SIX_SECOND) || offTheHealer) && c.game.eggsLoaded("red") >= FIFTY_ONE_REDS;
}
