import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { Command, Target, TrapName } from "../sim/commands/commands";
import type { Role } from "../sim/game";
import type { Food, ItemKind } from "../sim/items/items";
import type { Direction } from "../sim/penance/runners/runner";
import type { Slot } from "../sim/player/scroll-order";
import type { StallName } from "../sim/wave/stalls";
import type { Tile } from "../sim/tile";
import { MODULE_FILES } from "../scripting/module-files";
import { compiledModule, joinPath, SCRIPT_MODULES } from "../scripting/sandbox/script-module";
import type * as BaSim from "./core/api";

// what the editor checks scripts with: strict, and no DOM, since scripts run without one
const OPTIONS: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  target: ts.ScriptTarget.ES2022,
  lib: ["lib.es2022.d.ts"],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
};

const PACKAGE = "/node_modules/ba-sim";
const SCRIPT_FILE = "/script.ts";

// returns the compiler's messages for the scripts, by path, with the module's files as the "ba-sim" package, as the
// editor has it
function checkAll(scripts: Readonly<Record<string, string>>): string[] {
  const files = new Map([
    ...Object.entries(MODULE_FILES).map(([file, source]): [string, string] => [`${PACKAGE}/${file}`, source]),
    ...Object.entries(scripts),
  ]);
  const host = ts.createCompilerHost(OPTIONS);
  const { getSourceFile, fileExists, readFile, directoryExists } = host;
  host.getSourceFile = (name, version, ...rest) => {
    const text = files.get(name);
    return text === undefined ? getSourceFile(name, version, ...rest) : ts.createSourceFile(name, text, version);
  };
  host.fileExists = (name) => files.has(name) || fileExists(name);
  host.readFile = (name) => files.get(name) ?? readFile(name);
  const inPackage = (name: string) => [...files.keys()].some((file) => file.startsWith(`${name}/`));
  host.directoryExists = (name) => inPackage(name) || (directoryExists?.(name) ?? false);
  host.getCurrentDirectory = () => "/";
  const program = ts.createProgram(Object.keys(scripts), OPTIONS, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map((d) => `${d.file?.fileName ?? ""}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
}

function check(script: string): string[] {
  return checkAll({ [SCRIPT_FILE]: script });
}

// returns the code of each @example in the module's doc comments, with the file it's in
function examples(): { file: string; code: string }[] {
  return Object.entries(MODULE_FILES).flatMap(([file, source]) =>
    [...source.matchAll(/\/\*\*[\s\S]*?\*\//g)].flatMap(([comment]) => {
      const text = comment.replace(/^\s*\* ?/gm, "");
      return [...text.matchAll(/@example\n```ts\n([\s\S]*?)```/g)].map((match) => ({ file, code: match[1]! }));
    }),
  );
}

// returns the module file's source and its compiled form, by path (e.g. "./core/api")
function moduleFile(path: string) {
  return {
    source: MODULE_FILES[`${path.slice(2)}.ts`]!,
    compiled: compiledModule().find((file) => file.path === path)!,
  };
}

// returns the names the module file exports, following its re-exports
function exportsOf(path: string): string[] {
  const { source, compiled } = moduleFile(path);
  const own = [...source.matchAll(/^export (?:class|const|function\*?|interface|type) (\w+)/gm)].map(
    (match) => match[1]!,
  );
  const named = [...source.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap((match) =>
    match[1]!.split(",").map((name) => name.trim().replace(/^type /, "")),
  );
  const others = [...source.matchAll(/^export \* from "([^"]+)"/gm)].map((match) => compiled.requires[match[1]!]!);
  return [...own, ...named.filter((name) => name !== ""), ...others.flatMap(exportsOf)];
}

// the roles by the name their examples give the API, e.g. `a.walkTo`
const EXAMPLE_ROLES = { a: "attacker", c: "collector", h: "healer", d: "defender" } as const;

// a whole script as it is, and anything else as the body of a run in the role its API's name stands for, with every
// export imported, those of the example's own file included
function exampleScript(file: string, code: string): string {
  if (code.includes("export default")) {
    return code;
  }
  const packages = Object.entries(SCRIPT_MODULES).map(([name, path]) => ({ name, exports: exportsOf(path) }));
  const shared = new Set(packages.flatMap(({ exports }) => exports));
  const path = file.replace(/\.ts$/, "");
  const own = { name: `ba-sim/${path}`, exports: exportsOf(`./${path}`).filter((name) => !shared.has(name)) };
  // ba-sim/tiles/w10 has its own tiles by some of the names in ba-sim/tiles, which examples use
  const taken = new Set<string>();
  const imports = [...packages, own].map(({ name, exports }) => {
    const names = exports.filter((exported) => !taken.has(exported));
    names.forEach((exported) => taken.add(exported));
    return `import { ${names.join(", ")} } from "${name}";`;
  });
  const api = (["a", "c", "h"] as const).find((name) => new RegExp(`\\b${name}\\b[.,)]`).test(code)) ?? "d";
  const role = EXAMPLE_ROLES[api];
  return `${imports.join("\n")}
export default ${role}Script({ id: "example", name: "Example", role: "${role}", waves: [1], *run(${api}) {
${code}
} });`;
}

const DEFENDER = `import { defenderScript, tile } from "ba-sim";
import { sameTile } from "ba-sim/utils/basics";

const MAINSTACK = tile(36, 30);

export default defenderScript({
  id: "sample",
  name: "Sample",
  role: "defender",
  waves: [6],
  params: { stockClick: { kind: "seconds", label: "Stock click", default: 2.4 } },
  *run(d, { stockClick }) {
    yield* d.waitUntilTime(stockClick);
    yield* d.stock();
    yield* d.walkTo(MAINSTACK);
    yield* d.drop(3);
    const direction = yield* d.firstMovementOf(1);
    if (direction === "west" && d.game.traps.east.needsRepair) {
      yield* d.repair();
    }
    yield* d.waitUntil(() => d.game.runners.some((r) => r.dying || sameTile(r.position, MAINSTACK)));
    yield* d.send(...d.clicks.drop(1, d.badFood), d.clicks.walk(tile(30, 30)));
    d.note("done at " + d.time.toFixed(1));
  },
});
`;

function collector(body: string): string {
  return `import { collectorScript } from "ba-sim";
export default collectorScript({ id: "c", name: "C", role: "collector", waves: [1], *run(c) { ${body} } });`;
}

describe("the ba-sim module", () => {
  it("match the sim's own types", () => {
    expectTypeOf<BaSim.Tile>().toEqualTypeOf<Tile>();
    expectTypeOf<BaSim.Role>().toEqualTypeOf<Role>();
    expectTypeOf<BaSim.Slot>().toEqualTypeOf<Slot>();
    expectTypeOf<BaSim.Food>().toEqualTypeOf<Food>();
    expectTypeOf<BaSim.ItemKind>().toEqualTypeOf<ItemKind>();
    expectTypeOf<BaSim.Direction>().toEqualTypeOf<Direction>();
    expectTypeOf<BaSim.TrapName>().toEqualTypeOf<TrapName>();
    expectTypeOf<BaSim.StallName>().toEqualTypeOf<StallName>();
    expectTypeOf<BaSim.Target>().toEqualTypeOf<Target>();
    expectTypeOf<BaSim.Command>().toEqualTypeOf<Command>();
  });

  it("type-check a script that uses the API", () => {
    expect(check(DEFENDER)).toEqual([]);
  });

  it.each([
    ["a member outside the API", "c.notes;", "Property 'notes' does not exist"],
    ["another role's action", "yield* c.stock();", "Property 'stock' does not exist"],
    ["another role's click", "c.clicks.takeArrows();", "Property 'takeArrows' does not exist"],
    ["another role's call", 'c.heard === "accurate";', "no overlap"],
    ["a browser global", "fetch('x');", "Cannot find name 'fetch'"],
  ])("flag %s", (_, body, message) => {
    expect(check(collector(body)).join("\n")).toContain(message);
  });

  // a full program check, which runs past the default timeout while the other test files load the machine
  it("type-check every example in the docs", () => {
    const all = examples();
    expect(all.length).toBeGreaterThan(30);
    const scripts = Object.fromEntries(
      all.map(({ file, code }, i) => [`/examples/${i}-${file}`, exampleScript(file, code)]),
    );
    expect(checkAll(scripts)).toEqual([]);
  }, 30_000);

  it("imports only its own files, which the sandbox compiles in", () => {
    const outside = compiledModule().flatMap(({ path }) =>
      // import lines only, since doc examples import "ba-sim"
      [
        ...moduleFile(path).source.matchAll(
          /^(?:import|export) (?:type )?(?:\{[^}]*\}|\*(?: as \w+)?|\w+) from "([^"]+)"/gm,
        ),
      ]
        .map((match) => match[1]!)
        .filter((name) => !(name.startsWith(".") && `${joinPath(path, name).slice(2)}.ts` in MODULE_FILES)),
    );
    expect(outside).toEqual([]);
  });
});
