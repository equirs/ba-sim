import { MODULE_FILES } from "../module-files";
import * as BaSim from "../module/index";
import { compileScript } from "./compile";

/** The module a script imports helpers from. */
export const SCRIPT_MODULE_NAME = "ba-sim";

/** What a script imports from {@link SCRIPT_MODULE_NAME}, when it runs natively. */
export const SCRIPT_MODULE = BaSim;

let compiled: Record<string, string> | null = null;

/**
 * Returns the module's files compiled for the sandbox, by the path they import each other by (e.g. "./tile"), with
 * "./index" as the module itself.
 */
export function compiledModule(): Record<string, string> {
  compiled ??= Object.fromEntries(
    Object.entries(MODULE_FILES).map(([file, source]) => [`./${file.replace(/\.ts$/, "")}`, compileScript(source)]),
  );
  return compiled;
}
