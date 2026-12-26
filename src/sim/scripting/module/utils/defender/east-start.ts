import type { DefenderApi, ScriptSteps } from "../../core/api";
import { tile } from "../../core/tile";
import { NORTH_OF_TRAP, SHIR_MAINSTACK, TRAIL } from "../../tiles";
import { dropMainstack } from "./east-trap";
import { stockAtStart } from "./first-stock";

// bad food south of the trap, which brings back runners that crash
const SAFETY_FOOD = tile(43, 29);
// renders the healer spawn from out of its sight
const CUBBY = tile(42, 31);
const TO_TRAP = 12.0;
const TRAP_FOOD = 4;

/**
 * Plays the east start of waves 5-9 for a defender who doesn't lure the 6s healer. Stocks, drops safety food south of
 * the trap, hides in the cubby east of the cannon until the 12s spawn, then heads for the trap.
 *
 * @category Openings
 */
export function* eastStart(d: DefenderApi): ScriptSteps {
  yield* stockAtStart(d);
  yield* d.startWalking(SAFETY_FOOD);
  yield* d.waitUntilOn(SAFETY_FOOD);
  yield* d.dropAndWalk(1, CUBBY, d.badFood);
  yield* d.waitUntilTime(TO_TRAP);
  yield* d.startWalking(NORTH_OF_TRAP);
}

/**
 * Plays the {@link eastStart}, then drops the trap food, bad food on the trail and the mainstack.
 *
 * @category Openings
 */
export function* eastStartToMainstack(d: DefenderApi): ScriptSteps {
  yield* eastStart(d);
  // a tick on the trap food, as most players take, so a ws s second runner reaches the Henke mainstack with the
  // defender rather than stopping short behind them and crashing the first
  yield* d.dropOnArrival(TRAP_FOOD);
  yield* d.startWalking(SHIR_MAINSTACK);
  yield* d.waitUntilOn(TRAIL);
  yield* d.dropAndWalk(1, SHIR_MAINSTACK, d.badFood);
  yield* dropMainstack(d);
}
