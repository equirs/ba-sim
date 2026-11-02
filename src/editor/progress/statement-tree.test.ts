import ts from "typescript";
import { describe, expect, it } from "vitest";
import { statementAt, statementTree } from "./statement-tree";

const SOURCE = `function* helper(d) {
  yield* d.walkTo(
    tile(1, 2),
  );
}
const x = 1;`;

const TREE = statementTree(ts, ts.createSourceFile("helper.ts", SOURCE, ts.ScriptTarget.ESNext, false));

describe("statementAt", () => {
  it("returns the innermost statement holding the line", () => {
    expect(statementAt(TREE, 3)).toMatchObject({ start: 2, end: 4 });
    expect(statementAt(TREE, 1)).toMatchObject({ start: 1, end: 5 });
    expect(statementAt(TREE, 6)).toMatchObject({ start: 6, end: 6 });
  });

  it("returns null for a line outside every statement", () => {
    expect(statementAt(TREE, 7)).toBeNull();
  });
});
