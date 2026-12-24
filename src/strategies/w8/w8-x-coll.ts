import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import { TICK } from "ba-sim/utils/basics";
import { hearEgg } from "ba-sim/utils/calls";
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
import { AT_CONVERTER, EAST_HOPPER, EAST_LAUNCHER, WEST_EGG_WAIT } from "ba-sim/tiles";

const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
// up the west side out of the healers' sight
const WEST_SIDE = tile(18, 29);
// along the south of the cannons to the cannon's west side, out of the spawn's sight a step from where a red first call
// lures from
const BY_WEST_LURE = tile(36, 29);
// in the 36s spawn's sight on the cannon's west side, on the way to the hopper
const WEST_LURE = tile(35, 31);
// A blue first call converts to green by 29.4, so the collector leaves in time to reach the converter. A green one
// takes eggs a few seconds longer.
const LEAVE = { "red-egg": 23.4, "green-egg": 22.2, "blue-egg": 19.2 };
const BLUE_CONVERTED_BY = 29.4;
// The eggs worth leaving with to lure the 36s. A lone blue often breaks in its two rounds at the converter.
const WORTH_LURING = { "red-egg": 1, "green-egg": 1, "blue-egg": 2 };
// out of the spawn's sight beside the lure tile, which the 36s sees on 36.0
const BELOW_LURE = tile(44, 29);
const EAST_LURE = tile(44, 30);
const THIRTY_SIX_SPAWN = 36.0;
// the 36s follows the collector out east and around by the converter, then up north-east to the hopper
const LURE_LOOP = tile(48, 26);
const UP_NORTH_EAST = tile(42, 21);
const LOADED_BY = 54.0;
const SIX = 1;
// a red landing after the 48.0 spawn check can't bring the 54s out early
const SIX_SAFE_FROM = 47.4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const FIFTY_FOUR = 7;
// The main's cape stall keeps the hopper's last red from running out, so the reds past it are spare before the cape.
// They go at the 30s or 36s.
const KEPT_FOR_STALL = 1;
const SPARE_AT = [THIRTY, THIRTY_SIX];

/**
 * Wave 8 X. Runs up the west side with the attackers and takes the first call's eggs by the rangers. On reds, it lures
 * the 36s from the cannon's west side. On blues, it converts them to green by 29.4, and on greens it takes eggs a
 * little longer. Either way it shows itself to the 36s spawn from (44,30) and loops the 36s out east. Then it converts
 * the rest to red and comes up north-east to the hopper. With no eggs, or a single blue, it skips the 36s and stays
 * west for more. Loads by 54.0, shoots spare reds, then shoots during the main's stall.
 */
export default teammateScript({
  id: "w8-x-coll",
  name: "X coll",
  role: "collector",
  waves: [8],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* runUpWest(c, WEST_EGG_WAIT);
    const first = yield* hearEgg(c);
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

// comes along the south to the cannon's west side and shows itself to the 36s spawn on the way in
function* redsFromTheWest(c: PlayerApi): ScriptSteps {
  yield* c.walkTo(WEST_SIDE);
  yield* c.walkTo(BY_WEST_LURE);
  yield* c.waitUntilTime(THIRTY_SIX_SPAWN - TICK);
  yield* c.walkTo(WEST_LURE);
  // the 36s picks a player it sees once out
  yield* c.waitUntilTime(THIRTY_SIX_SPAWN + TICK);
  yield* loadReds(c, EAST_HOPPER);
}

/**
 * Converts blues to green first, then shows itself to the 36s spawn on 36.0 and loops it out east while converting to
 * red.
 */
function* lureFromTheEast(c: PlayerApi, blue: boolean): ScriptSteps {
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

function eggsUntil(c: PlayerApi, leave: number) {
  return { wait: WEST_EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done: () => c.time >= leave };
}

// one round at the converter, e.g. blues to green
function* convertOnce(c: PlayerApi): ScriptSteps {
  const blue = c.me.count("blue-egg");
  yield* c.send(c.clicks.convertEggs());
  yield* c.waitUntil(() => c.me.count("blue-egg") < blue || blue === 0);
}

// fires the spare reds before the main's cape stall, as the launcher would hit the 30s or 36s
function* shootSpareReds(c: PlayerApi): ScriptSteps {
  const plan: RedPlan = { savedFor: FIFTY_FOUR, saved: KEPT_FOR_STALL, spareAt: SPARE_AT, cue: () => false };
  const sixMayBeHit = () => c.time < SIX_SAFE_FROM && redMayHit(c, EAST_LAUNCHER, SIX);
  while (!clickLandsInStall(c) && c.game.eggsLoaded("red") > KEPT_FOR_STALL) {
    yield* sixMayBeHit() ? c.wait() : redStep(c, EAST_LAUNCHER, plan);
  }
}
