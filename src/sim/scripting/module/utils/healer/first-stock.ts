import type { HealerApi, PoisonFood, ScriptSteps } from "../../core/api";
import { TICK } from "../../core/time";
import { HEALER_DISPENSER } from "../../tiles";

// the healer reaches the dispenser by then
const FIRST_CLICK = 1.2;
// a click on the tick the first take lands is lost, so the second waits a tick longer
const SECOND_CLICK = 2.4;

const clickTime = (i: number) => (i === 0 ? FIRST_CLICK : SECOND_CLICK + (i - 1) * TICK);

/** How a healer stocks for the first call. */
export interface FirstStock {
  /** Whether to end with a Stock-Up, which is the default. */
  readonly stock?: boolean;
  /** Whether to alch the horn on the way, which leaves room for a food. */
  readonly alch?: boolean;
  /** The ticks to wait before setting off, e.g. so the defender lures the 6s. */
  readonly delay?: number;
}

/**
 * Walks to the dispenser at the wave's start, takes the first call's food `takes` times and stocks up, a click a tick
 * from 1.2. Returns the call on the tick after the last click, when the walk out can start.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { stockFirstCall } from "ba-sim/utils/healer";
 *
 * export default healerScript({
 *   id: "one-x",
 *   name: "1x",
 *   role: "healer",
 *   waves: [8],
 *   *run(h) {
 *     // 5 of the call and a Stock-Up, which leaves 12 of it
 *     const call = yield* stockFirstCall(h, 1);
 *     h.note(`stocked ${call}`);
 *   },
 * });
 * ```
 *
 * @category Stocking
 */
export function* stockFirstCall(
  h: HealerApi,
  takes: number,
  { stock = true, alch = false, delay = 0 }: FirstStock = {},
): ScriptSteps<PoisonFood> {
  yield* h.wait(delay);
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  if (alch) {
    yield* h.alchHorn();
  }
  const call = yield* h.hearCall();
  const clicks = [
    ...Array.from({ length: takes }, () => h.clicks.takePoison(call)),
    ...(stock ? [h.clicks.stockPoison()] : []),
  ];
  const at = (i: number) => clickTime(i) + delay * TICK;
  for (const [i, click] of clicks.entries()) {
    yield* h.waitUntilTime(at(i));
    yield* h.send(click);
  }
  yield* h.waitUntilTime(at(clicks.length));
  return call;
}
