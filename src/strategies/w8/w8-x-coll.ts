import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import { TICK } from "ba-sim/utils/basics";
import {
  clickLandsInStall,
  convertToRed,
  eggsHeld,
  loadReds,
  redMayHit,
  redStep,
  shootDuringStall,
  takeWestEggs,
  type RedPlan,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { loadLateEggs, takeTrapEggs } from "ba-sim/presets";
import { AT_CONVERTER, EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT, WEST_SIDE } from "ba-sim/tiles";
// Leave times. Blues have to convert to green by 29.4, so leave earliest. Greens can wait a few seconds longer.
const LEAVE = { "red-egg": 23.4, "green-egg": 22.2, "blue-egg": 19.2 };
// How many eggs make the 36s lure worth it. A single blue often breaks since it converts twice.
const WORTH_LURING = { "red-egg": 1, "green-egg": 1, "blue-egg": 2 };

/**
 * Run up with attackers, grab first call eggs by the rangers.
 * Reds: lure the 36s from the west side of the cannon. Blues/greens: convert, lure it from (44,30) and loop it out
 * east, then up to the hopper. If you have nothing or a single blue, skip the lure and stay west for more.
 * Load by 54.0, shoot spare reds, then shoot during main's stall.
 */
export default collectorScript({
  id: "w8-x-coll",
  name: "X coll",
  role: "collector",
  waves: [8],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* runUpWest(c, WEST_EGG_WAIT);
    const first = yield* c.hearCall();
    yield* takeWestEggs(c, eggsUntil(c, LEAVE[first]));
    if (eggsHeld(c) < WORTH_LURING[first]) {
      c.note("too few eggs from the first call");
      yield* loadLateEggs(c);
    } else if (first === "red-egg") {
      yield* redsFromTheWest(c);
    } else {
      yield* lureFromTheEast(c, first === "blue-egg");
    }
    if (c.game.eggsLoaded("red") === 0) {
      yield* takeTrapEggs(c);
    }
    yield* shootSpareReds(c);
    yield* shootDuringStall(c, EAST_LAUNCHER);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

const REDS_WANTED = 6;
const OTHERS_WANTED = 8;

function eggsUntil(c: CollectorApi, leave: number) {
  return { wait: WEST_EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done: () => c.time >= leave };
}

// come along the south of the cannons, a step away from the west lure tile but out of los
const BY_WEST_LURE = tile(36, 29);
// 36s sees you here on the west side of the cannon, on the way to the hopper
const WEST_LURE = tile(35, 31);
const THIRTY_SIX_SPAWN = 36.0;

// come along the south, show yourself to the 36s on the way in
function* redsFromTheWest(c: CollectorApi): ScriptSteps {
  yield* c.walkTo(WEST_SIDE);
  yield* c.walkTo(BY_WEST_LURE);
  yield* c.waitUntilTime(THIRTY_SIX_SPAWN - TICK);
  yield* c.walkTo(WEST_LURE);
  // 36s picks a target once it's out
  yield* c.waitUntilTime(THIRTY_SIX_SPAWN + TICK);
  yield* loadReds(c, EAST_HOPPER);
}

const BLUE_CONVERTED_BY = 29.4;
// next to the lure tile but out of los, 36s sees the lure tile on 36.0
const BELOW_LURE = tile(44, 29);
const EAST_LURE = tile(44, 30);
// loop the 36s out east, around the converter, then up northeast to the hopper
const LURE_LOOP = tile(48, 26);
const UP_NORTH_EAST = tile(42, 21);
const LOADED_BY = 54.0;

/** Convert blues to green first, show yourself to the 36s on 36.0, then loop it out east while converting to red. */
function* lureFromTheEast(c: CollectorApi, blue: boolean): ScriptSteps {
  if (blue) {
    yield* c.walkTo(AT_CONVERTER);
    if (c.time > BLUE_CONVERTED_BY) {
      c.note("reached the converter late");
    }
    yield* convertOnce(c);
  } else {
    yield* c.walkTo(WEST_SIDE);
  }
  yield* c.walkTo(BELOW_LURE);
  yield* c.waitUntilTime(THIRTY_SIX_SPAWN - TICK);
  yield* c.walkTo(EAST_LURE);
  yield* c.walkTo(LURE_LOOP);
  yield* c.walkTo(AT_CONVERTER);
  yield* convertToRed(c);
  yield* c.walkTo(UP_NORTH_EAST);
  yield* loadReds(c, EAST_HOPPER);
  if (c.time > LOADED_BY) {
    c.note("loaded late");
  }
}

// convert once, e.g. blues to green
function* convertOnce(c: CollectorApi): ScriptSteps {
  const blue = c.me.count("blue-egg");
  yield* c.send(c.clicks.convertEggs());
  yield* c.waitUntil(() => c.me.count("blue-egg") < blue || blue === 0);
}

const SIX = 1;
// reds landing after the 48.0 check can't bring the 54s out early
const SIX_SAFE_FROM = 47.4;
const [THIRTY, THIRTY_SIX, FIFTY_FOUR] = [5, 6, 7];
// Main's stall keeps the last red from running out, so anything past that is spare. Shoot those at the 30s or 36s.
const KEPT_FOR_STALL = 1;
const SPARE_AT = [THIRTY, THIRTY_SIX];

// shoot spare reds before main's cape if they'd hit the 30s or 36s
function* shootSpareReds(c: CollectorApi): ScriptSteps {
  const plan: RedPlan = { savedFor: FIFTY_FOUR, saved: KEPT_FOR_STALL, spareAt: SPARE_AT, cue: () => false };
  const sixMayBeHit = () => c.time < SIX_SAFE_FROM && redMayHit(c, EAST_LAUNCHER, SIX);
  while (!clickLandsInStall(c) && c.game.eggsLoaded("red") > KEPT_FOR_STALL) {
    yield* sixMayBeHit() ? c.wait() : redStep(c, EAST_LAUNCHER, plan);
  }
}
