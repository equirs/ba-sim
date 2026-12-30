import type {
  AttackerScriptInfo,
  CollectorScriptInfo,
  DefenderScriptInfo,
  HealerScriptInfo,
  Params,
  ParamValues,
  PlayerApi,
  TutorialSlide,
} from "../ba-sim/core/api";
import type { AttackerScript, CollectorScript, DefenderScript, HealerScript, RoleScript, ScriptSteps } from "./script";
import type { Role } from "../sim/game";

export type {
  CodeSwap,
  AttackerScriptInfo,
  CollectorScriptInfo,
  DefenderScriptInfo,
  HealerCode,
  HealerScriptInfo,
  Param,
  Params,
  ParamValues,
  SecondsParam,
  TileParam,
  ToggleParam,
} from "../ba-sim/core/api";

export { attackerScript, collectorScript, defenderScript, healerScript } from "../ba-sim/core/scripts";

export type ScriptInfo = AttackerScriptInfo | CollectorScriptInfo | DefenderScriptInfo | HealerScriptInfo;

/** The function each role's scripts default-export the result of. */
export const SCRIPT_HELPERS: Readonly<Record<Role, string>> = {
  attacker: "attackerScript",
  collector: "collectorScript",
  defender: "defenderScript",
  healer: "healerScript",
};

/** Returns the tutorials a script lists, if any. */
export function listedTutorials({ tutorials }: Pick<ScriptInfo, "tutorials">): readonly TutorialSlide[] {
  return (typeof tutorials === "function" ? tutorials() : tutorials) ?? [];
}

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
export function scriptOf<P extends Params>(
  info: AttackerScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): AttackerScript;
export function scriptOf<P extends Params>(
  info: CollectorScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): CollectorScript;
export function scriptOf(info: ScriptInfo, overrides?: Partial<ParamValues>): RoleScript;
export function scriptOf<P extends Params>(
  info: AttackerScriptInfo<P> | CollectorScriptInfo<P> | DefenderScriptInfo<P> | HealerScriptInfo<P>,
  overrides?: Partial<ParamValues<P>>,
): RoleScript {
  const values = paramValues(info.params, overrides);
  // a script's run takes the API of its own role
  const run = info.run as (api: PlayerApi, values: ParamValues<P>) => ScriptSteps;
  return (api: PlayerApi) => run(api, values);
}
