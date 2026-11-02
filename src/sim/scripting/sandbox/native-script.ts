import { builtInSource } from "../../../strategies/sources";
import type { ScriptInfo } from "../script-info";
import { checkMetadata, compileScript } from "./compile";
import { SCRIPT_MODULE, SCRIPT_MODULE_NAME } from "./script-module";
import { traced } from "./traced-api";

/**
 * Loads a script to run natively, for the dev build's own scripts and fast sweeps. Production builds never call this,
 * so shared scripts always run in the sandbox there.
 */
export function loadNativeScript(source: string): ScriptInfo {
  if (!import.meta.env.DEV) {
    throw new Error("Scripts run natively only in dev builds");
  }
  return runNatively(source);
}

/**
 * Loads a built-in script from its source to run natively in any build, so its waits name the lines the editor shows.
 * Takes an id rather than a source, so only the app's own scripts run this way.
 */
export async function loadBuiltInScript(id: string): Promise<ScriptInfo> {
  return runNatively(await builtInSource(id));
}

function runNatively(source: string): ScriptInfo {
  const module: { exports: Record<string, unknown> } = { exports: {} };
  const require = (name: string) => {
    if (name !== SCRIPT_MODULE_NAME) {
      throw new Error(`Scripts can only import "${SCRIPT_MODULE_NAME}", not "${name}"`);
    }
    return SCRIPT_MODULE;
  };
  new Function("exports", "require", "module", compileScript(source))(module.exports, require, module);
  const info = module.exports.default as ScriptInfo;
  checkMetadata(info);
  if (typeof info.create !== "function") {
    throw new Error("A script's default export needs a create function");
  }
  return traced(info);
}
