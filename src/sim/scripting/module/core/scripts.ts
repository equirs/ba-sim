import type { AttackerScriptInfo, CollectorScriptInfo, DefenderScriptInfo, HealerScriptInfo, Params } from "./api";

/**
 * Returns the defender script info as given, typing `run`'s values from the params. Default-export the result.
 *
 * @example
 * ```ts
 * import { defenderScript, tile } from "ba-sim";
 *
 * export default defenderScript({
 *   id: "my-defender",
 *   name: "My defender",
 *   role: "defender",
 *   waves: [1],
 *   *run(d) {
 *     yield* d.waitUntilTime(0.6);
 *     yield* d.stock();
 *     yield* d.walkTo(tile(36, 42));
 *     yield* d.drop(5);
 *   },
 * });
 * ```
 *
 * @category Entry points
 */
export function defenderScript<P extends Params = Record<never, never>>(
  info: DefenderScriptInfo<P>,
): DefenderScriptInfo<P> {
  return info;
}

/**
 * Returns the healer script info as given, typing `run`'s values from the params. Default-export the result.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 *
 * export default healerScript({
 *   id: "my-healer",
 *   name: "My healer",
 *   role: "healer",
 *   waves: [1],
 *   *run(h) {
 *     yield* h.stockPoison();
 *   },
 * });
 * ```
 *
 * @category Entry points
 */
export function healerScript<P extends Params = Record<never, never>>(info: HealerScriptInfo<P>): HealerScriptInfo<P> {
  return info;
}

/**
 * Returns the attacker script info as given, typing `run`'s values from the params. Default-export the result.
 *
 * @example
 * ```ts
 * import { attackerScript } from "ba-sim";
 * import { FIGHTER_CAVE } from "ba-sim/tiles";
 *
 * export default attackerScript({
 *   id: "my-attacker",
 *   name: "My attacker",
 *   role: "attacker",
 *   waves: [5],
 *   *run(a) {
 *     yield* a.walkTo(FIGHTER_CAVE);
 *     yield* a.waitUntilTime(30.0);
 *     yield* a.stall("herblore-cape");
 *   },
 * });
 * ```
 *
 * @category Entry points
 */
export function attackerScript<P extends Params = Record<never, never>>(
  info: AttackerScriptInfo<P>,
): AttackerScriptInfo<P> {
  return info;
}

/**
 * Returns the collector script info as given, typing `run`'s values from the params. Default-export the result.
 *
 * @example
 * ```ts
 * import { collectorScript, tile } from "ba-sim";
 *
 * export default collectorScript({
 *   id: "my-collector",
 *   name: "My collector",
 *   role: "collector",
 *   waves: [1],
 *   *run(c) {
 *     c.keepCalling();
 *     yield* c.waitUntilTime(20.4);
 *     yield* c.take(tile(30, 40), yield* c.hearCall());
 *   },
 * });
 * ```
 *
 * @category Entry points
 */
export function collectorScript<P extends Params = Record<never, never>>(
  info: CollectorScriptInfo<P>,
): CollectorScriptInfo<P> {
  return info;
}
