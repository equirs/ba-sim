import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { Command, Target, TrapName } from "../../commands";
import type { Role } from "../../game";
import type { Food, ItemKind } from "../../items";
import type { Direction } from "../../runners/runner";
import type { StallName } from "../../stalls";
import type { Tile } from "../../tile";
import { MODULE_FILES } from "../module-files";
import type * as BaSim from "./api";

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

// returns the compiler's messages for a script, with the module's files as the "ba-sim" package, as the editor has it
function check(script: string): string[] {
  const files = new Map([
    ...Object.entries(MODULE_FILES).map(([file, source]): [string, string] => [`${PACKAGE}/${file}`, source]),
    [SCRIPT_FILE, script],
  ]);
  const host = ts.createCompilerHost(OPTIONS);
  const { getSourceFile, fileExists, readFile, directoryExists } = host;
  host.getSourceFile = (name, version, ...rest) => {
    const text = files.get(name);
    return text === undefined ? getSourceFile(name, version, ...rest) : ts.createSourceFile(name, text, version);
  };
  host.fileExists = (name) => files.has(name) || fileExists(name);
  host.readFile = (name) => files.get(name) ?? readFile(name);
  host.directoryExists = (name) => `${PACKAGE}/`.startsWith(`${name}/`) || (directoryExists?.(name) ?? false);
  host.getCurrentDirectory = () => "/";
  const program = ts.createProgram([SCRIPT_FILE], OPTIONS, host);
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

const DEFENDER = `import { defenderScript, tile, sameTile } from "ba-sim";

const MAINSTACK = tile(36, 30);

export default defenderScript({
  id: "sample",
  name: "Sample",
  role: "defender",
  waves: [6],
  params: { stockClick: { kind: "seconds", label: "Stock click", default: 2.4 } },
  create({ stockClick }) {
    return function* (d) {
      yield* d.waitUntilTime(stockClick);
      yield* d.stock();
      yield* d.walkTo(MAINSTACK);
      yield* d.dropCall(3);
      const direction = yield* d.firstMovementOf(1);
      if (direction === "west" && d.game.traps.east.needsRepair) {
        yield* d.repair();
      }
      yield* d.waitUntil(() => d.game.runners.some((r) => r.dying || sameTile(r.position, MAINSTACK)));
      yield* d.send(...d.clicks.drop(d.badFood), d.clicks.walk(tile(30, 30)));
      d.note("done at " + d.time.toFixed(1));
    };
  },
});
`;

function collector(body: string): string {
  return `import { teammateScript } from "ba-sim";
export default teammateScript({ id: "c", name: "C", role: "collector", waves: [1], params: {}, create() {
  return function* (c) { ${body} };
} });`;
}

describe("the ba-sim module", () => {
  it("match the sim's own types", () => {
    expectTypeOf<BaSim.Tile>().toEqualTypeOf<Tile>();
    expectTypeOf<BaSim.Role>().toEqualTypeOf<Role>();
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
    ["a browser global", "fetch('x');", "Cannot find name 'fetch'"],
  ])("flag %s", (_, body, message) => {
    expect(check(collector(body)).join("\n")).toContain(message);
  });

  it("imports only its own files, which the sandbox compiles in", () => {
    const imports = Object.values(MODULE_FILES).flatMap((source) =>
      [...source.matchAll(/from "([^"]+)"/g)].map((match) => match[1]!),
    );
    expect(imports.filter((path) => !(path.startsWith("./") && `${path.slice(2)}.ts` in MODULE_FILES))).toEqual([]);
  });
});
