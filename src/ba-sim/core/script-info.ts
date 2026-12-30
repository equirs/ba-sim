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
   * The tutorials the script can show, in order, for the tutorial browser. Return them from a function to declare them
   * below the script.
   *
   * @example
   * ```ts
   * import { defenderScript } from "ba-sim";
   *
   * export default defenderScript({
   *   id: "my-defender",
   *   name: "My defender",
   *   role: "defender",
   *   waves: [1],
   *   tutorials: () => [OPENING],
   *   *run(d) {
   *     d.showTutorial(OPENING);
   *     yield* d.stock();
   *   },
   * });
   *
   * const OPENING = { title: "Opening", body: "Stock before you move.\n\nStrat by [Henke](https://example.com)." };
   * ```
   */
  readonly tutorials?: readonly TutorialSlide[] | (() => readonly TutorialSlide[]);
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
 * in spawn order, separated by spaces:
 *
 * - `3(21)`: the last food lands at 21 seconds or later.
 * - `1[54]`: the rp lands before 54 seconds.
 * - A line that starts with "+" continues the call above it.
 * - Other lines show as text, and the first one is the code's name.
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
  /**
   * The wave end the code aims for, in seconds. The last call shows healers whose poison kills them by then as done.
   */
  readonly end?: number;
  /**
   * The healers, by spawn order, that the code feeds after their first poison timer on purpose, e.g. the 6s in W5 Cape.
   * The overlay marks any other healer poisoned that late as missed.
   */
  readonly latePoison?: readonly number[];
  /**
   * Codes played instead on a call or event, e.g. a 12s spraying the player, which swaps the 6s's and 12s's foods.
   * The overlay only shows them with its swap setting on.
   */
  readonly swaps?: readonly CodeSwap[];
}

/**
 * A code that replaces the main one once something happens in the wave. Without its own `end`, it keeps the main
 * code's. The trigger is one of these:
 *
 * - `sprayedBy` and `before`: the healer with that spawn order sprays the player before that time, in seconds.
 * - `firstEgg`: the collector's first call is for that egg.
 * - `chat`: a teammate types one of the calls, ignoring case, e.g. "no b".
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
