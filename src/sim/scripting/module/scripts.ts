import type { DefenderScriptInfo, Params, TeammateScriptInfo } from "./api";

/** Returns the defender script info as given, typing `create`'s values from the params. Default-export the result. */
export function defenderScript<P extends Params>(info: DefenderScriptInfo<P>): DefenderScriptInfo<P> {
  return info;
}

/** Returns the teammate script info as given, typing `create`'s values from the params. Default-export the result. */
export function teammateScript<P extends Params>(info: TeammateScriptInfo<P>): TeammateScriptInfo<P> {
  return info;
}
