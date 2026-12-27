import type { CollectorApi, ScriptSteps } from "../../core/api";
import { TICK } from "../../core/time";
import { tile } from "../../core/tile";
import { AT_CONVERTER, EAST_HOPPER, WEST_SIDE } from "../../tiles";
import { convertToRed, eggsHeld, loadReds, takeEggs, westOfHealerSight } from "../../utils/cannon/collecting";
import { callReds } from "../../utils/cannon/red-calls";
import { HOPPER_CAP } from "../../mechanics";
// enough first call eggs to leave with, otherwise wait for second call
const ENOUGH = 4;
// Leaves time to convert and load by 54.0. Reds loaded during main's stall don't come out until it ends.
const LEAVE = { "red-egg": 41.4, "green-egg": 35.4, "blue-egg": 34.2 };
const SOUTH_OF_CANNON = tile(36, 29);
const UP_NORTH_EAST = tile(42, 21);

/**
 * If you don't have enough eggs to lure the 36s, stay west for more. Use second call eggs if there still aren't enough.
 * Convert if they aren't red, call how many you have (e.g. "5r"), load by 54.0.
 */
export function* loadLateEggs(c: CollectorApi): ScriptSteps {
  const first = yield* c.hearCall();
  yield* takeEggs(c, yield* wanted(c), () => false, westOfHealerSight);
  if (c.me.bagEggs + eggsHeld(c) < ENOUGH) {
    // reds convert to green, so you can't turn two colors into red together
    yield* emptyBag(c);
    yield* c.drop(c.me.count(first), first);
    yield* c.waitUntil(() => c.heard !== null && c.heard !== first);
    c.note("took the second call's eggs");
    const leave = LEAVE[yield* c.hearCall()];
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

// fill the bag, some will break converting
const OTHERS_WANTED = 8;

function* wanted(c: CollectorApi): ScriptSteps<number> {
  return (yield* c.hearCall()) === "red-egg" ? HOPPER_CAP : OTHERS_WANTED;
}

function* emptyBag(c: CollectorApi): ScriptSteps {
  yield* c.send(c.clicks.emptyBag());
  yield* c.waitUntil(() => c.me.bagEggs === 0);
}
