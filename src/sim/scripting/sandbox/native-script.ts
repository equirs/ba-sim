import { builtInSource } from "../../../strategies/sources";
import type { ScriptInfo } from "../script-info";
import { checkMetadata, compileScript } from "./compile";
import { compiledModule, IMPORT_RULE, SCRIPT_MODULES } from "./script-module";
import { traced } from "./traced-api";

type Exports = Record<string, unknown>;
type Require = (name: string) => unknown;

let scriptModules: Readonly<Record<string, Exports>> | null = null;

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
    const loaded = loadScriptModules()[name];
    if (loaded === undefined) {
      throw new Error(`${IMPORT_RULE}, not "${name}"`);
    }
    return loaded;
  };
  run(compileScript(source), module, require);
  const info = module.exports.default as ScriptInfo;
  checkMetadata(info);
  if (typeof info.run !== "function") {
    throw new Error("A script's default export needs a run function");
  }
  return traced(info);
}

// loads "ba-sim" from its source rather than importing it, so its stack frames name its files like the sandbox's do
function loadScriptModules(): Readonly<Record<string, Exports>> {
  if (scriptModules === null) {
    const files = new Map(compiledModule().map((file) => [file.path, file]));
    const loaded = new Map<string, { exports: Exports }>();
    const load = (path: string): Exports => {
      let module = loaded.get(path);
      if (module === undefined) {
        const file = files.get(path)!;
        module = { exports: {} };
        loaded.set(path, module);
        run(`${file.code}\n//# sourceURL=${file.url}`, module, (name) => load(file.requires[name]!));
      }
      return module.exports;
    };
    const entries = Object.entries(SCRIPT_MODULES).map(([name, path]): [string, Exports] => [
      name,
      Object.freeze(load(path)),
    ]);
    scriptModules = Object.fromEntries(entries);
  }
  return scriptModules;
}

function run(code: string, module: { exports: Exports }, require: Require): void {
  new Function("exports", "require", "module", code)(module.exports, require, module);
}
