import type { AttackerApi } from "./attacker-api";
import type { CollectorApi } from "./collector-api";
import type { DefenderApi } from "./defender-api";
import type { Format, Tile } from "./game-terms";
import type { HealerApi } from "./healer-api";
import type { EggItem } from "./items";
import type { ScriptSteps } from "./player-api";
import type { TutorialSlide } from "./tutorials";

/**
 * A time on the wave timer, in seconds, e.g. a stock click.
 *
 * @category Entry points
 */
export interface SecondsParam {
  readonly kind: "seconds";
  readonly label: string;
  readonly default: number;
}

/** @category Entry points */
export interface TileParam {
  readonly kind: "tile";
  readonly label: string;
  readonly default: Tile;
}

/**
 * An option that is on or off, e.g. a teammate that stays put.
 *
 * @category Entry points
 */
export interface ToggleParam {
  readonly kind: "toggle";
  readonly label: string;
  readonly default: boolean;
}

/** @category Entry points */
export type Param = SecondsParam | TileParam | ToggleParam;

/** @category Entry points */
export type Params = Readonly<Record<string, Param>>;

/** @category Entry points */
export type ParamValues<P extends Params = Params> = { readonly [K in keyof P]: P[K]["default"] };

interface ScriptInfoBase<P extends Params> {
  /** Names the script in presets, e.g. "w6-60s-def". Keep it when the name changes. */
  readonly id: string;
  readonly name: string;
  readonly waves: readonly number[];
  /** The formats the script is for, e.g. `["DuoAtt"]`. Leave it out for all of them. */
  readonly formats?: readonly Format[];
  /**
   * Values a preset can change, by name, each with a label and a default.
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
   *   params: { mainstack: { kind: "tile", label: "Mainstack", default: tile(36, 40) } },
   *   *run(d, { mainstack }) {
   *     yield* d.stock();
   *     yield* d.walkTo(mainstack);
   *     yield* d.drop(3);
   *   },
   * });
   * ```
   */
  readonly params?: P;
  /**
   * The tutorials the script can show, in order, for the tutorial browser.
   *
   * @example
   * ```ts
   * import { defenderScript } from "ba-sim";
   *
   * const OPENING = { title: "Opening", body: "Stock before you move.\n\nStrat by [Henke](https://example.com)." };
   *
   * export default defenderScript({
   *   id: "my-defender",
   *   name: "My defender",
   *   role: "defender",
   *   waves: [1],
   *   tutorials: [OPENING],
   *   *run(d) {
   *     d.showTutorial(OPENING, { ticks: 3 });
   *     yield* d.stock();
   *   },
   * });
   * ```
   */
  readonly tutorials?: readonly TutorialSlide[];
}

/** @category Entry points */
export interface DefenderScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "defender";
  /** Whether the script can use the jogre bones kit, which the team panel then offers to bring. */
  readonly bonesKit?: boolean;
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(d) {}`. */
  run(d: DefenderApi, values: ParamValues<P>): ScriptSteps;
}

/**
 * A healer code as players write it, which the healer codes overlay shows. Each line is a call, with the healers' foods
 * in spawn order split by spaces. "(t)" means the last food lands at or after t seconds, and "[t]" that the rp lands
 * strictly before t. A line starting with "+" continues the call above. Other lines show as text, the first as a name.
 *
 * @example
 * ```ts
 * { text: "57s\n6 5 3(21) 4(27)\n0 0 0 0 spam spam" }
 * ```
 *
 * @category Entry points
 */
export interface HealerCode {
  readonly text: string;
  /** The toggle param that picks this code. A code without one plays while no other code's toggle is on. */
  readonly toggle?: string;
  /** The wave end the code aims for, in seconds. The last call shows healers whose poison kills them by then as done. */
  readonly end?: number;
  /**
   * The healers by spawn order whose first food the code lands after their spawn's poison timer, e.g. the 6s in W5 Cape.
   * The first call shows other healers poisoned late as missed.
   */
  readonly latePoison?: readonly number[];
  /** Codes played instead on a call or event, e.g. a 12s spraying the player, which swaps the 6s's and 12s's foods. */
  readonly swaps?: readonly CodeSwap[];
}

/**
 * A code played instead once the healer with the spawn order sprays the player before the time, in seconds, when the
 * first call's egg for the collector is the one given, or once a teammate says one of the calls in chat (e.g. "no b"),
 * ignoring case. Without an end of its own, it aims for the code's.
 *
 * @category Entry points
 */
export type CodeSwap = { readonly text: string; readonly end?: number } & (
  | { readonly sprayedBy: number; readonly before: number }
  | { readonly firstEgg: EggItem }
  | { readonly chat: readonly string[] }
);

/** @category Entry points */
export interface HealerScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "healer";
  /** The codes the script plays, for the healer codes overlay. */
  readonly codes?: readonly HealerCode[];
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(h) {}`. */
  run(h: HealerApi, values: ParamValues<P>): ScriptSteps;
}

/** @category Entry points */
export interface AttackerScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "attacker";
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(a) {}`. */
  run(a: AttackerApi, values: ParamValues<P>): ScriptSteps;
}

/** @category Entry points */
export interface CollectorScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "collector";
  /** Plays the wave with the API, given the parameter values. Write it as a generator method, e.g. `*run(c) {}`. */
  run(c: CollectorApi, values: ParamValues<P>): ScriptSteps;
}
