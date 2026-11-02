import ts from "typescript";
import { describe, expect, it } from "vitest";
import { MODULE_FILES } from "../../sim/scripting/module-files";
import { tileAt } from "./tile-evaluator";

const SCRIPT = "/scripts/script.ts";

// compiles the script with the "ba-sim" module where the editor puts it
function program(source: string): ts.Program {
  const files = new Map([
    [SCRIPT, source],
    ...Object.entries(MODULE_FILES).map(([file, text]) => [`/node_modules/ba-sim/${file}`, text] as const),
  ]);
  const options: ts.CompilerOptions = {
    strict: true,
    noLib: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Node10,
  };
  const host: ts.CompilerHost = {
    getSourceFile: (name, target) => {
      const text = files.get(name);
      return text === undefined ? undefined : ts.createSourceFile(name, text, target);
    },
    fileExists: (name) => files.has(name),
    readFile: (name) => files.get(name),
    getDefaultLibFileName: () => "lib.d.ts",
    writeFile: () => {},
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
  };
  return ts.createProgram([SCRIPT], options, host);
}

// returns the tile at the first occurrence of the marked text
function tileUnder(source: string, marked: string, from = 0) {
  return tileAt(ts, program(source), SCRIPT, source.indexOf(marked, from));
}

describe("tileAt", () => {
  it("finds a literal tile(x, y)", () => {
    const source = `import { tile } from "ba-sim";\nconst at = tile(30, 41);`;
    expect(tileUnder(source, "41")).toEqual({ x: 30, y: 41 });
  });

  it("follows imported constants through re-exports", () => {
    const source = `import { NORTH_WEST_OF_TRAP, LOG_SPAWNS } from "ba-sim/tiles";
import { LURE } from "ba-sim/strats";
NORTH_WEST_OF_TRAP;
LOG_SPAWNS[1];
LURE;`;
    expect(tileUnder(source, "NORTH_WEST_OF_TRAP;")).toEqual({ x: 44, y: 35 });
    expect(tileUnder(source, "LOG_SPAWNS[1]")).toEqual({ x: 29, y: 46 });
    expect(tileUnder(source, "LURE;")).toEqual({ x: 46, y: 36 });
  });

  it("works out arithmetic on other tiles, from the innermost tile out", () => {
    const source = `import { tile } from "ba-sim";\nimport { EAST_TRAP } from "ba-sim/tiles";\nfunction* f() { const a = tile(EAST_TRAP.x + 2, -(1 - EAST_TRAP.y)); }`;
    expect(tileUnder(source, "EAST_TRAP.x")).toEqual({ x: 45, y: 34 });
    expect(tileUnder(source, "+ 2")).toEqual({ x: 47, y: 33 });
    expect(tileUnder(source, "a =")).toEqual({ x: 47, y: 33 });
  });

  it("reads object literals", () => {
    const source = `const x = 3;\nconst at = { x, y: x * 2 };\nat;`;
    expect(tileUnder(source, "at;")).toEqual({ x: 3, y: 6 });
  });

  it("returns null for tiles that depend on the game", () => {
    const source = `import { tile, type Tile } from "ba-sim";\nfunction f(next: Tile) { let a = tile(1, 2); next; a; }`;
    expect(tileUnder(source, "next;")).toBeNull();
    expect(tileUnder(source, "a;")).toBeNull();
  });

  it("ignores functions named tile from outside the module", () => {
    const source = `function tile(x: number, y: number) { return { x: y, y: x }; }\ntile(1, 2);`;
    expect(tileUnder(source, "tile(1")).toBeNull();
  });

  it("stops at a constant that refers to itself", () => {
    const source = `const a: { x: number; y: number } = { x: a.x, y: 1 };\na;`;
    expect(tileUnder(source, "a;")).toBeNull();
  });
});
