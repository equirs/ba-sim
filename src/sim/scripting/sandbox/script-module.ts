import { MODULE_URL_PREFIX } from "../line-trace";
import { MODULE_FILES } from "../module-files";
import { compileScript } from "./compile";

/** The module a script imports helpers from. */
export const SCRIPT_MODULE_NAME = "ba-sim";

/** A "ba-sim" file compiled to CommonJS. */
export interface CompiledFile {
  /** The path the other files import it by (e.g. "./tile"), with "./index" as the module itself. */
  readonly path: string;
  /** Names the file's stack frames. */
  readonly url: string;
  readonly code: string;
}

let compiled: readonly CompiledFile[] | null = null;

/** Returns the module's files compiled for the loaders, which run each one under its own URL. */
export function compiledModule(): readonly CompiledFile[] {
  compiled ??= Object.entries(MODULE_FILES).map(([file, source]) => ({
    path: `./${file.replace(/\.ts$/, "")}`,
    url: `${MODULE_URL_PREFIX}${file}`,
    code: compileScript(source),
  }));
  return compiled;
}
