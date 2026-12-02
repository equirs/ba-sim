import type {
  DefenderScriptInfo,
  HealerScriptInfo,
  Params,
  ParamValues,
  PlayerApi,
  TeammateScriptInfo,
} from "./module/core/api";
import type { DefenderScript, HealerScript, RoleScript, Script, ScriptSteps } from "./script";

export type {
  CodeSwap,
  DefenderScriptInfo,
  HealerCode,
  HealerScriptInfo,
  Param,
  Params,
  ParamValues,
  SecondsParam,
  TeammateScriptInfo,
  TileParam,
  ToggleParam,
} from "./module/core/api";

export { defenderScript, healerScript, teammateScript } from "./module/core/scripts";

export type ScriptInfo = DefenderScriptInfo | HealerScriptInfo | TeammateScriptInfo;

/** Returns the parameter defaults with the overrides applied. */
export function paramValues<P extends Params>(
  params: P | undefined,
  overrides: Partial<ParamValues<P>> = {},
): ParamValues<P> {
  const defaults = Object.fromEntries(Object.entries(params ?? {}).map(([name, param]) => [name, param.default]));
  return { ...defaults, ...overrides } as ParamValues<P>;
}

/** Creates the script with the parameter defaults and overrides. */
export function scriptOf<P extends Params>(
  info: DefenderScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): DefenderScript;
export function scriptOf<P extends Params>(
  info: HealerScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): HealerScript;
export function scriptOf<P extends Params>(info: TeammateScriptInfo<P>, overrides?: Partial<ParamValues<P>>): Script;
export function scriptOf(info: ScriptInfo, overrides?: Partial<ParamValues>): RoleScript;
export function scriptOf<P extends Params>(
  info: DefenderScriptInfo<P> | HealerScriptInfo<P> | TeammateScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): RoleScript {
  const values = paramValues(info.params, overrides);
  // a script's run takes the API of its own role
  const run = info.run as (api: PlayerApi, values: ParamValues<P>) => ScriptSteps;
  return (api: PlayerApi) => run(api, values);
}
