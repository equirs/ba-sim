import type { Members } from "./members";
import { compiledModule, IMPORT_RULE, SCRIPT_MODULES, type CompiledFile } from "./script-module";
import { missingYieldStar } from "./traced-api";

// takes the host object off the global, and seeds Math.random so a rewind replays the same rolls (mulberry32)
const PRELUDE = `const host = globalThis.__host;
delete globalThis.__host;

let seed = 1;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

`;

// builds the API object from the members, and the hooks the host calls, around the script info
const API = `// functions the script passed to the host, by id, until the step that took them finishes
const fns = new Map();
let nextFn = 0;
const encode = (args, owned) =>
  JSON.stringify(
    args.map((arg) => {
      if (typeof arg !== "function") return arg;
      const id = nextFn++;
      fns.set(id, arg);
      owned.push(id);
      return { __fn: id };
    }),
  );

// reads by path and arguments, as JSON, for the rest of the tick; parsing each time hands out fresh copies
const cache = new Map();
const cached = (key, load) => {
  let json = cache.get(key);
  if (json === undefined) {
    json = load();
    cache.set(key, json);
  }
  return JSON.parse(json).value;
};

// the stack where the script started waiting on a step, which stays put while the step waits
let waited = null;

// an error for each step the script made but hasn't started, made on the line that called it
const unstarted = new Set();

function* step(path, args, made) {
  unstarted.delete(made);
  const owned = [];
  const id = host.start(path, encode(args, owned));
  let recorded = false;
  try {
    for (;;) {
      const next = JSON.parse(host.next(id));
      if (next.done) return next.value;
      if (!recorded) {
        waited = { stack: new Error().stack, step: Number(id) };
        recorded = true;
      }
      yield next.value;
    }
  } finally {
    owned.forEach((fn) => fns.delete(fn));
    host.end(id);
  }
}

const api = {};
for (const [path, kind] of Object.entries(members)) {
  const keys = path.split(".");
  const name = keys.pop();
  const owner = keys.reduce((object, key) => (object[key] ??= {}), api);
  if (kind === "get") {
    Object.defineProperty(owner, name, { get: () => cached(path, () => host.get(path)), enumerable: true });
  } else if (kind === "read") {
    owner[name] = (...args) => {
      const json = JSON.stringify(args);
      return cached(path + json, () => host.call(path, json));
    };
  } else if (kind === "act") {
    owner[name] = (...args) => JSON.parse(host.call(path, JSON.stringify(args))).value;
  } else {
    owner[name] = (...args) => {
      const made = new Error(missingYieldStars[path]);
      unstarted.add(made);
      return step(path, args, made);
    };
  }
}

let steps = null;
globalThis.__meta = () => {
  const tutorials = info?.tutorials;
  return JSON.stringify(typeof tutorials === "function" ? { ...info, tutorials: tutorials() } : info);
};
globalThis.__start = (values) => {
  steps = info.run(api, JSON.parse(values));
};
globalThis.__step = () => {
  cache.clear();
  waited = null;
  const next = steps.next();
  // a step that hasn't started by the script's next yield never runs
  const [made] = unstarted;
  if (made !== undefined) throw made;
  return JSON.stringify({ done: next.done === true, value: next.done ? null : next.value, waited });
};
globalThis.__callFn = (id, args) => JSON.stringify({ value: fns.get(Number(id))(...JSON.parse(args)) });
`;

/** A program for a sandbox to evaluate, with the file name its stack frames show. */
export interface GuestProgram {
  readonly code: string;
  readonly file: string;
}

/**
 * Returns the programs a sandbox runs, in order: one per "ba-sim" file, then one that loads the compiled script module
 * and builds the API object from the members, each reaching the host through `__host`. The last leaves these hooks on
 * the global object for the host:
 *
 * - `__meta()` returns the script info's JSON, with its listed tutorials but without `run`
 * - `__start(values)` starts the script's `run` on the API object, with the parameter values' JSON
 * - `__step()` runs the script to its next yield and returns `{ done, value, waited }` as JSON, where `waited` holds the
 *   stack and step id if the script started waiting on an API step
 * - `__callFn(id, args)` calls a function the script passed to the host, e.g. a `waitUntil` condition
 */
export function guestPrograms(members: Members, code: string): GuestProgram[] {
  return [...compiledModule().map(moduleFileProgram), { code: mainSource(members, code), file: "script.js" }];
}

// runs on its own, so its frames show the file's URL, and wrapped like Function wraps a body, so they show the same
// lines as when the file runs natively
function moduleFileProgram({ path, url, code }: CompiledFile): GuestProgram {
  const name = JSON.stringify(path);
  return {
    code: `(globalThis.__moduleFiles ??= {})[${name}] = function anonymous(exports,require,module\n) {\n${code}\n};`,
    file: url,
  };
}

function mainSource(members: Members, code: string): string {
  const requires = Object.fromEntries(compiledModule().map((file) => [file.path, file.requires]));
  const module = `// the "ba-sim" module's files, which import only each other, by path
const moduleFiles = globalThis.__moduleFiles;
delete globalThis.__moduleFiles;
const fileRequires = ${JSON.stringify(requires)};
const loadedFiles = {};
const loadFile = (path) => {
  let loaded = loadedFiles[path];
  if (loaded === undefined) {
    loaded = loadedFiles[path] = { exports: {} };
    moduleFiles[path](loaded.exports, (name) => loadFile(fileRequires[path][name]), loaded);
  }
  return loaded.exports;
};
const scriptModules = Object.fromEntries(
  Object.entries(${JSON.stringify(SCRIPT_MODULES)}).map(([name, path]) => [name, Object.freeze(loadFile(path))]),
);
const module = { exports: {} };
const require = (name) => {
  const loaded = scriptModules[name];
  if (loaded === undefined) {
    throw new Error(${JSON.stringify(IMPORT_RULE)} + ', not "' + name + '"');
  }
  return loaded;
};
// built from a string, so the script's code sees only globals and can't close the function early
Function("exports", "require", "module", ${JSON.stringify(code)})(module.exports, require, module);
const info = module.exports.default;

`;
  return [
    '"use strict";',
    "(() => {",
    PRELUDE,
    module,
    `const members = ${JSON.stringify(members)};`,
    `const missingYieldStars = ${JSON.stringify(stepErrors(members))};`,
    API,
    "})();",
  ].join("\n");
}

function stepErrors(members: Members): Record<string, string> {
  const steps = Object.entries(members).filter(([, kind]) => kind === "step");
  return Object.fromEntries(steps.map(([path]) => [path, missingYieldStar(path.split(".").at(-1)!)]));
}
