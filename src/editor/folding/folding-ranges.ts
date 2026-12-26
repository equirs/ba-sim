import type * as TS from "typescript";

// the worker passes in Monaco's bundled TypeScript, tests the npm package
type Ts = typeof TS;

/** The lines (from 1) a fold covers. The first one stays visible. */
export interface FoldingRange {
  readonly start: number;
  readonly end: number;
  readonly kind: "imports" | "constants" | "comment" | "code";
}

/**
 * Returns a file's folds: its imports as one, each run of top-level constants as one, and the language service's
 * outlining spans.
 */
export function foldingRanges(ts: Ts, file: TS.SourceFile, spans: readonly TS.OutliningSpan[]): FoldingRange[] {
  const lineOf = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1;
  const runs = (kind: FoldingRange["kind"], fits: (statement: TS.Statement) => boolean): FoldingRange[] =>
    runsOf(file.statements, fits).map((run) => ({
      start: lineOf(run[0]!.getStart(file)),
      end: lineOf(run.at(-1)!.getEnd()),
      kind,
    }));
  const outlined = spans
    .filter(({ kind }) => kind !== ts.OutliningSpanKind.Imports)
    .map(({ textSpan, kind }): FoldingRange => {
      const end = textSpan.start + textSpan.length;
      // a closing bracket stays visible
      const closes = /[\])}`]/.test(file.text[end - 1] ?? "");
      return {
        start: lineOf(textSpan.start),
        end: lineOf(end) - (closes ? 1 : 0),
        kind: kind === ts.OutliningSpanKind.Comment ? "comment" : "code",
      };
    });
  // of folds that start on the same line, Monaco keeps the first
  return [
    ...runs("imports", (statement) => ts.isImportDeclaration(statement)),
    ...runs("constants", (statement) => isConstant(ts, statement)),
    ...outlined,
  ].filter(({ start, end }) => end > start);
}

function isConstant(ts: Ts, statement: TS.Statement): boolean {
  return (
    ts.isVariableStatement(statement) &&
    statement.declarationList.declarations.every(
      ({ initializer }) =>
        initializer !== undefined && !ts.isArrowFunction(initializer) && !ts.isFunctionExpression(initializer),
    )
  );
}

function runsOf<T>(items: readonly T[], fits: (item: T) => boolean): T[][] {
  const runs: T[][] = [];
  let run: T[] = [];
  for (const item of items) {
    if (!fits(item)) {
      run = [];
      continue;
    }
    if (run.length === 0) {
      runs.push(run);
    }
    run.push(item);
  }
  return runs;
}
