import type { Members } from "./members";
import { compiledModule, SCRIPT_MODULE_NAME, type CompiledFile } from "./script-module";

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
  return JSON.parse(json);
};

// the stack where the script started waiting on a step, which stays put while the step waits
let waited = null;

function* step(path, args) {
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
    owner[name] = (...args) => JSON.parse(host.call(path, JSON.stringify(args)));
  } else {
    owner[name] = (...args) => step(path, args);
  }
}

let steps = null;
globalThis.__meta = () => JSON.stringify(info, (key, value) => (key === "create" ? undefined : value));
globalThis.__start = (values) => {
  steps = info.create(JSON.parse(values))(api);
};
globalThis.__step = () => {
  cache.clear();
  waited = null;
  const next = steps.next();
  return JSON.stringify({ done: next.done === true, value: next.done ? null : next.value, waited });
};
globalThis.__callFn = (id, args) => JSON.stringify(fns.get(Number(id))(...JSON.parse(args)) ?? null);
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
 * - `__meta()` returns the script info's JSON, without `create`
 * - `__start(values)` creates the script with the parameter values' JSON and starts it on the API object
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
  const module = `// the "ba-sim" module's files, which import only each other
const moduleFiles = globalThis.__moduleFiles;
delete globalThis.__moduleFiles;
const loadedFiles = {};
const loadFile = (name) => {
  let loaded = loadedFiles[name];
  if (loaded === undefined) {
    loaded = loadedFiles[name] = { exports: {} };
    moduleFiles[name](loaded.exports, loadFile, loaded);
  }
  return loaded.exports;
};
const scriptModule = Object.freeze(loadFile("./index"));
const module = { exports: {} };
const require = (name) => {
  if (name !== ${JSON.stringify(SCRIPT_MODULE_NAME)}) {
    throw new Error('Scripts can only import "${SCRIPT_MODULE_NAME}", not "' + name + '"');
  }
  return scriptModule;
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
    API,
    "})();",
  ].join("\n");
}
