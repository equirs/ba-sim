import type { ScriptInfo } from "../script-info";
import { checkMetadata, compileScript } from "./compile";
import { SCRIPT_MODULE, SCRIPT_MODULE_NAME } from "./script-module";

/**
 * Loads a script to run natively, for the dev build's own scripts and fast sweeps. Production builds never call this,
 * so shared scripts always run in the sandbox there.
 */
export function loadNativeScript(source: string): ScriptInfo {
  if (!import.meta.env.DEV) {
    throw new Error("Scripts run natively only in dev builds");
  }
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
  return info;
}
