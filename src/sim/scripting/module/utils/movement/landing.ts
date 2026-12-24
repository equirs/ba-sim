import type { PlayerApi, ScriptSteps } from "../../core/api";

/**
 * Waits out a clicked action that lands on the next tick, which would lose a walk or action sent now.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { letLand } from "ba-sim/utils/basics";
 * import { SPAWN_MEET } from "ba-sim/tiles";
 *
 * export default healerScript({
 *   id: "meet",
 *   name: "Meet",
 *   role: "healer",
 *   waves: [5],
 *   *run(h) {
 *     yield* h.stockPoison();
 *     yield* h.send(h.clicks.feed(1, yield* h.hearCall()));
 *     yield* letLand(h);
 *     yield* h.send(h.clicks.walk(SPAWN_MEET));
 *   },
 * });
 * ```
 *
 * @category Running steps
 */
export function* letLand(p: PlayerApi): ScriptSteps {
  while (p.me.landing) {
    yield* p.wait();
  }
}
