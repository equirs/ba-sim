import type { DefenderScriptInfo, Params, TeammateScriptInfo } from "./api";

// the params of a script that leaves them out
type NoParams = Record<never, never>;

/** Returns the defender script info as given, typing `run`'s values from the params. Default-export the result. */
export function defenderScript<P extends Params = NoParams>(info: DefenderScriptInfo<P>): DefenderScriptInfo<P> {
  return info;
}

/** Returns the teammate script info as given, typing `run`'s values from the params. Default-export the result. */
export function teammateScript<P extends Params = NoParams>(info: TeammateScriptInfo<P>): TeammateScriptInfo<P> {
  return info;
}
