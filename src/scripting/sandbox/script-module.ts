import { MODULE_URL_PREFIX } from "../run/line-trace";
import { MODULE_FILES } from "../module-files";
import { compileScript } from "./compile";

/** The modules scripts import, by the name they import them by, each with the path of the file that loads it. */
export const SCRIPT_MODULES: Readonly<Record<string, string>> = {
  "ba-sim": "./index",
  "ba-sim/mechanics": "./mechanics",
  "ba-sim/tiles": "./tiles",
  "ba-sim/tiles/w10": "./tiles/w10",
  "ba-sim/utils/basics": "./utils/basics",
  "ba-sim/utils/movement": "./utils/movement",
  "ba-sim/utils/penance": "./utils/penance",
  "ba-sim/utils/calls": "./utils/calls",
  "ba-sim/utils/healer": "./utils/healer",
  "ba-sim/utils/defender": "./utils/defender",
  "ba-sim/utils/attacker": "./utils/attacker",
  "ba-sim/utils/cannon": "./utils/cannon",
  "ba-sim/utils/wave-end": "./utils/wave-end",
  "ba-sim/presets": "./presets",
};

const NAMES = Object.keys(SCRIPT_MODULES).map((name) => `"${name}"`);

/** Starts the error for a script's import of another module, which ends with the module's name. */
export const IMPORT_RULE = `Scripts can only import ${NAMES.slice(0, -1).join(", ")} or ${NAMES.at(-1)}`;

/** A "ba-sim" file compiled to CommonJS. */
export interface CompiledFile {
  /** The path from the module's folder, without the extension (e.g. "./core/tile"). */
  readonly path: string;
  /** Names the file's stack frames. */
  readonly url: string;
  readonly code: string;
  /** The paths of the files it requires, by the name it requires them by (e.g. "../tiles"). */
  readonly requires: Readonly<Record<string, string>>;
}

let compiled: readonly CompiledFile[] | null = null;

/** Returns the module's files compiled for the loaders, which run each one under its own URL. */
export function compiledModule(): readonly CompiledFile[] {
  compiled ??= Object.entries(MODULE_FILES).map(([file, source]) => {
    const path = `./${file.replace(/\.ts$/, "")}`;
    const code = compileScript(source);
    const names = [...code.matchAll(/require\((['"])(\.[^'"]+)\1\)/g)].map((match) => match[2]!);
    return {
      path,
      url: `${MODULE_URL_PREFIX}${file}`,
      code,
      requires: Object.fromEntries(names.map((name) => [name, joinPath(path, name)])),
    };
  });
  return compiled;
}

/** Returns the path of the file another file imports by the name, e.g. "./tiles" for "../tiles" in "./utils/x". */
export function joinPath(from: string, name: string): string {
  const parts = from.split("/").slice(0, -1);
  for (const part of name.split("/")) {
    if (part === "..") {
      parts.pop();
    } else if (part !== ".") {
      parts.push(part);
    }
  }
  return parts.join("/");
}
