import type { DefenderScriptInfo, Params, ParamValues, TeammateScriptInfo } from "./ba-sim";
import type { DefenderScript, Script } from "./script";

export type {
  DefenderScriptInfo,
  Param,
  Params,
  ParamValues,
  SecondsParam,
  TeammateScriptInfo,
  TileParam,
} from "./ba-sim";

export type ScriptInfo = DefenderScriptInfo | TeammateScriptInfo;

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
