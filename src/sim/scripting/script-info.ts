import type { Role } from "../game";
import type { Tile } from "../tile";
import type { DefenderScript, Script } from "./script";

/** A time on the wave timer, e.g. a stock click. */
export interface SecondsParam {
  readonly kind: "seconds";
  readonly label: string;
  readonly default: number;
}

export interface TileParam {
  readonly kind: "tile";
  readonly label: string;
  readonly default: Tile;
}

export type Param = SecondsParam | TileParam;
export type Params = Readonly<Record<string, Param>>;
export type ParamValues<P extends Params = Params> = { readonly [K in keyof P]: P[K]["default"] };

interface ScriptInfoBase<P extends Params> {
  /** Names the script in presets, e.g. "w6-60s". Kept when the name changes. */
  readonly id: string;
  readonly name: string;
  readonly waves: readonly number[];
  readonly tags?: readonly string[];
  readonly params: P;
}

export interface DefenderScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: "defender";
  create(values: ParamValues<P>): DefenderScript;
}

export interface TeammateScriptInfo<P extends Params = Params> extends ScriptInfoBase<P> {
  readonly role: Exclude<Role, "defender">;
  create(values: ParamValues<P>): Script;
}

export type ScriptInfo = DefenderScriptInfo | TeammateScriptInfo;

/** Returns the script info as given, typing `create`'s values from the params. */
export function defenderScript<P extends Params>(info: DefenderScriptInfo<P>): DefenderScriptInfo<P> {
  return info;
}

export function teammateScript<P extends Params>(info: TeammateScriptInfo<P>): TeammateScriptInfo<P> {
  return info;
}

/** Returns the parameter defaults with the overrides applied. */
export function paramValues<P extends Params>(params: P, overrides: Partial<ParamValues<P>> = {}): ParamValues<P> {
  const defaults = Object.fromEntries(Object.entries(params).map(([name, param]) => [name, param.default]));
  return { ...defaults, ...overrides } as ParamValues<P>;
}

/** Creates the script with the parameter defaults and overrides. */
export function scriptOf<P extends Params>(
  info: DefenderScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): DefenderScript;
export function scriptOf<P extends Params>(info: TeammateScriptInfo<P>, overrides?: Partial<ParamValues<P>>): Script;
export function scriptOf<P extends Params>(
  info: DefenderScriptInfo<P> | TeammateScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): DefenderScript | Script {
  return info.create(paramValues(info.params, overrides));
}
