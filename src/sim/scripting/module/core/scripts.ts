import type { DefenderScriptInfo, HealerScriptInfo, Params, TeammateScriptInfo } from "./api";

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
 * @category Writing a script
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
 * @category Writing a script
 */
export function healerScript<P extends Params = Record<never, never>>(info: HealerScriptInfo<P>): HealerScriptInfo<P> {
  return info;
}

/**
 * Returns the teammate script info as given, typing `run`'s values from the params. Default-export the result.
 *
 * @example
 * ```ts
 * import { teammateScript } from "ba-sim";
 * import { FIGHTER_CAVE } from "ba-sim/tiles";
 *
 * export default teammateScript({
 *   id: "my-attacker",
 *   name: "My attacker",
 *   role: "attacker",
 *   waves: [5],
 *   *run(m) {
 *     yield* m.walkTo(FIGHTER_CAVE);
 *     yield* m.waitUntilTime(30.0);
 *     yield* m.stall("herblore-cape");
 *   },
 * });
 * ```
 *
 * @category Writing a script
 */
export function teammateScript<P extends Params = Record<never, never>>(
  info: TeammateScriptInfo<P>,
): TeammateScriptInfo<P> {
  return info;
}
