import ts from "typescript";
import { describe, expect, it } from "vitest";
import type { ScriptEnd } from "../../scripting/run/line-trace";
import { lineMarks } from "./line-marks";
import { statementTree } from "./statement-tree";
import type { ScopedTrace } from "./trace-scope";

// line numbers are in the comments
const SOURCE = `export default {
  create() {
    return function* (d) {
      d.note("a"); // 4
      yield* d.wait(1); // 5
      const x = 1; // 6
      if (x > 0) { // 7
        d.note("b"); // 8
      }
      yield* helper(d); // 10
      yield* d.waitUntil(() => { return true; }); // 11
      d.note("end"); // 12
    };
  },
};

function* helper(d) {
  yield* d.wait(1); // 18
  d.note("in helper"); // 19
  yield* d.wait(1); // 20
}`;

// without parent nodes, as the worker's files may be
const TREE = statementTree(ts, ts.createSourceFile("script.ts", SOURCE, ts.ScriptTarget.ESNext, false));

function trace(end: ScriptEnd | null = { tick: 5, how: "finished" }): ScopedTrace {
  return {
    waits: [
      { tick: 0, lines: [5], step: 1 },
      { tick: 1, lines: [10, 18], step: 2 },
      { tick: 2, lines: [10, 20], step: 3 },
      { tick: 3, lines: [11], step: 4 },
      { tick: 4, lines: [11], step: 4 },
    ],
    end,
  };
}

function marksAt(tick: number, end?: ScriptEnd | null) {
  const { finished, waiting } = lineMarks(trace(end), tick, TREE);
  return { finished: Object.fromEntries(finished), waiting };
}

describe("lineMarks", () => {
  it("marks the lines before the first wait as finished on its tick", () => {
    expect(marksAt(0)).toEqual({ finished: { 4: 0 }, waiting: [5] });
  });

  it("marks a returned step's line and what ran after it, but not a branch it may have skipped", () => {
    expect(marksAt(1)).toEqual({ finished: { 4: 0, 5: 1, 6: 1, 7: 1 }, waiting: [10, 18] });
  });

  it("follows the script into its own functions and back", () => {
    expect(marksAt(2).finished).toMatchObject({ 18: 2, 19: 2 });
    expect(marksAt(3)).toEqual({ finished: { 4: 0, 5: 1, 6: 1, 7: 1, 18: 2, 19: 2, 20: 3, 10: 3 }, waiting: [11] });
  });

  it("keeps waiting on a step that hasn't returned, and doesn't mistake its callback for a function it's in", () => {
    expect(marksAt(4)).toEqual(marksAt(3));
  });

  it("finishes the rest of the script when it returns", () => {
    expect(marksAt(5)).toEqual({ finished: { ...marksAt(3).finished, 11: 5, 12: 5 }, waiting: [] });
  });

  it("finishes nothing more for a script that was stopped", () => {
    expect(marksAt(5, { tick: 5, how: "stopped" })).toEqual({ finished: marksAt(3).finished, waiting: [] });
  });
});
