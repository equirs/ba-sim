import type { ScriptInfo } from "../sim/scripting/script-info";
import { SCRIPTS } from "../strategies/catalog";

/** Loads the built-in scripts from their sources, so the lines they wait on are the ones the editor shows. */
export async function loadBuiltInScripts(): Promise<ScriptInfo[]> {
  const { loadBuiltInScript } = await import("../sim/scripting/sandbox/native-script");
  return Promise.all(SCRIPTS.map((info) => loadBuiltInScript(info.id)));
}
