import { builtInSource } from "../../../strategies/sources";
import type { ScriptInfo } from "../script-info";
import { checkMetadata, compileScript } from "./compile";
import { compiledModule, SCRIPT_MODULE_NAME } from "./script-module";
import { traced } from "./traced-api";

type Exports = Record<string, unknown>;
type Require = (name: string) => unknown;

let scriptModule: Exports | null = null;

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
  const module = { exports: {} as Exports };
  const require = (name: string) => {
    if (name !== SCRIPT_MODULE_NAME) {
      throw new Error(`Scripts can only import "${SCRIPT_MODULE_NAME}", not "${name}"`);
    }
    return loadScriptModule();
  };
  run(compileScript(source), module, require);
  const info = module.exports.default as ScriptInfo;
  checkMetadata(info);
  if (typeof info.create !== "function") {
    throw new Error("A script's default export needs a create function");
  }
  return traced(info);
}

// loads "ba-sim" from its source rather than importing it, so its stack frames name its files like the sandbox's do
function loadScriptModule(): Exports {
  if (scriptModule === null) {
    const files = new Map(compiledModule().map((file) => [file.path, file]));
    const loaded = new Map<string, { exports: Exports }>();
    const load = (path: string): Exports => {
      let module = loaded.get(path);
      if (module === undefined) {
        const file = files.get(path);
        if (file === undefined) {
          throw new Error(`"${SCRIPT_MODULE_NAME}" has no file "${path}"`);
        }
        module = { exports: {} };
        loaded.set(path, module);
        run(`${file.code}\n//# sourceURL=${file.url}`, module, load);
      }
      return module.exports;
    };
    scriptModule = Object.freeze(load("./index"));
  }
  return scriptModule;
}

function run(code: string, module: { exports: Exports }, require: Require): void {
  new Function("exports", "require", "module", code)(module.exports, require, module);
}
