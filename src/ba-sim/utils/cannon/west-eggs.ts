import type { CollectorApi, ScriptSteps, Tile } from "../../core/api";
import { EAST_HOPPER, WEST_EGG_WAIT } from "../../tiles";
import { runUpWest } from "../movement/run-up";
import { eggsToEastCannon, loadRedsSavingOne, takeWestEggs } from "./collecting";

// 6 reds are enough, but 7-8 of another color convert into more reds
const REDS_WANTED = 6;
const OTHERS_WANTED = 8;

/** When a collector leaves the west side, and its route to the converter. */
export interface WestEggTrip {
  /** When the collector leaves, if it has enough reds. The first call's eggs stop dropping at 30.0. */
  readonly leaveBy: number;
  /** The tiles down the west side to the converter, out of the healers' sight. */
  readonly westSide: readonly Tile[];
}

/**
 * Runs up the west side with the attackers, takes the first call's eggs, converts them to red and loads the east
 * hopper, keeping one red back for a reload.
 *
 * @category Openings
 */
export function* westEggsToEastHopper(c: CollectorApi, { leaveBy, westSide }: WestEggTrip): ScriptSteps {
  yield* runUpWest(c, WEST_EGG_WAIT);
  const done = () => c.me.bagEggs >= REDS_WANTED && c.time >= leaveBy;
  yield* takeWestEggs(c, { wait: WEST_EGG_WAIT, reds: REDS_WANTED, others: OTHERS_WANTED, done });
  yield* eggsToEastCannon(c, westSide);
  yield* loadRedsSavingOne(c, EAST_HOPPER);
}
