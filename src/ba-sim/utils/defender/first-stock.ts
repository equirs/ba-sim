import type { DefenderApi, ScriptSteps } from "../../core/api";
import { tile } from "../../core/tile";

const TOWARD_DISPENSER = tile(33, 16);

/**
 * The earliest stock click after calling for the healer, which has the food in the inventory at 2.4.
 *
 * @category Openings
 */
export const PERFECT_STOCK_CLICK = 0.6;

/**
 * Stocks up at the start of waves 1-9. The first tick has no call to make yet, so it steps toward the dispenser.
 *
 * @category Openings
 */
export function* stockAtStart(d: DefenderApi): ScriptSteps {
  yield* d.send(d.clicks.walk(TOWARD_DISPENSER));
  yield* d.stock();
}
