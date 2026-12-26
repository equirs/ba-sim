import ts from "typescript";
import { describe, expect, it } from "vitest";
import { foldingRanges } from "./folding-ranges";

const SOURCE = `import { tile } from "ba-sim";
import {
  TICK,
} from "ba-sim/utils/basics";

const SIX = 1;
// a comment between constants
const FOODS = [
  1,
];
const east = () => true;
const LAST = 2;

function* helper(d) {
  yield* d.wait();
}`;

function rangesOf(source: string) {
  const host: ts.LanguageServiceHost = {
    getScriptFileNames: () => ["a.ts"],
    getScriptVersion: () => "1",
    getScriptSnapshot: (name) => (name === "a.ts" ? ts.ScriptSnapshot.fromString(source) : undefined),
    getCurrentDirectory: () => "",
    getCompilationSettings: () => ({ noLib: true }),
    getDefaultLibFileName: () => "lib.d.ts",
    fileExists: (name) => name === "a.ts",
    readFile: () => undefined,
  };
  const service = ts.createLanguageService(host);
  return foldingRanges(ts, service.getProgram()!.getSourceFile("a.ts")!, service.getOutliningSpans("a.ts"));
}

describe("foldingRanges", () => {
  it("folds all imports as one", () => {
    expect(rangesOf(SOURCE).filter(({ kind }) => kind === "imports")).toEqual([{ start: 1, end: 4, kind: "imports" }]);
  });

  it("folds a run of constants up to the next function", () => {
    const constants = rangesOf(SOURCE).filter(({ kind }) => kind === "constants");
    expect(constants).toEqual([{ start: 6, end: 10, kind: "constants" }]);
  });

  it("keeps a block's closing bracket visible", () => {
    expect(rangesOf(SOURCE)).toContainEqual({ start: 14, end: 15, kind: "code" });
  });

  it("leaves out folds of a single line", () => {
    expect(rangesOf('import { tile } from "ba-sim";\nconst SIX = 1;')).toEqual([]);
  });
});
