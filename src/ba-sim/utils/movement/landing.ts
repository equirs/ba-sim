import type { PlayerApi, ScriptSteps } from "../../core/api";

/**
 * Waits for a clicked action that lands on the next tick, since a walk or action sent now would be lost.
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
 *     yield* h.startWalking(SPAWN_MEET);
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
