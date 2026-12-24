import type { PlayerApi, ScriptSteps } from "../../core/api";
import { TICK } from "../../core/time";
import { tile } from "../../core/tile";
import { AT_CONVERTER, EAST_HOPPER } from "../../tiles";
import { heardEgg, hearEgg } from "../../utils/calls/heard-calls";
import {
  convertToRed,
  eggsHeld,
  HOPPER_CAP,
  loadReds,
  takeEggs,
  westOfHealerSight,
} from "../../utils/cannon/collecting";
import { callReds } from "../../utils/cannon/red-calls";

// what the bag holds, as some eggs break converting
const OTHERS_WANTED = 8;
// this many of the first call's eggs are worth leaving with, rather than waiting for the second call's
const ENOUGH = 4;
// Each leaves time to convert and load by 54.0. The main's cape stall holds back reds loaded later until it ends.
const LEAVE = { "red-egg": 41.4, "green-egg": 35.4, "blue-egg": 34.2 };
// down the west side and along the south, out of the healer spawn's sight
const WEST_SIDE = tile(18, 29);
const SOUTH_OF_CANNON = tile(36, 29);
const UP_NORTH_EAST = tile(42, 21);

/**
 * Plays on for a W8 X collector with too few eggs by the time it would leave to lure the 36s, which needs eggs to be
 * worth it. Stays west for the rest of the first call's eggs, or the second call's when those are too few, converts
 * them if they aren't red, calls the reds in chat (e.g. "5r") and loads them by 54.0.
 */
export function* loadLateEggs(c: PlayerApi): ScriptSteps {
  const first = yield* hearEgg(c);
  yield* takeEggs(c, yield* wanted(c), () => false, westOfHealerSight);
  if (c.me.bagEggs + eggsHeld(c) < ENOUGH) {
    // the converter turns reds green, so two colors held never both come out red
    yield* emptyBag(c);
    yield* c.send(...c.clicks.drop(first, c.me.count(first)));
    yield* c.waitUntil(() => heardEgg(c) !== null && heardEgg(c) !== first);
    c.note("took the second call's eggs");
    const leave = LEAVE[yield* hearEgg(c)];
    yield* takeEggs(c, yield* wanted(c), () => c.time >= leave - TICK / 2, westOfHealerSight);
  }
  yield* emptyBag(c);
  yield* c.walkTo(WEST_SIDE);
  if (c.me.count("blue-egg") + c.me.count("green-egg") > 0) {
    yield* c.walkTo(AT_CONVERTER);
    yield* convertToRed(c);
    callReds(c);
    yield* c.walkTo(UP_NORTH_EAST);
  } else {
    callReds(c);
    yield* c.walkTo(SOUTH_OF_CANNON);
  }
  yield* loadReds(c, EAST_HOPPER);
}

function* wanted(c: PlayerApi): ScriptSteps<number> {
  return (yield* hearEgg(c)) === "red-egg" ? HOPPER_CAP : OTHERS_WANTED;
}

function* emptyBag(c: PlayerApi): ScriptSteps {
  yield* c.send(c.clicks.emptyBag());
  yield* c.waitUntil(() => c.me.bagEggs === 0);
}
