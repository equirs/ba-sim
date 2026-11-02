import type * as TS from "typescript";

// the worker passes in Monaco's bundled TypeScript, tests the npm package
type Ts = typeof TS;

/** A statement by its lines (from 1), with the statement lists nested in it (e.g. an if's branches). */
export interface StatementNode {
  readonly start: number;
  readonly end: number;
  readonly blocks: readonly StatementBlock[];
}

/** Statements that run in order, e.g. a loop's body. */
export interface StatementBlock {
  /** Whether the block is a function's body, where a call starts and returns. */
  readonly body: boolean;
  readonly statements: readonly StatementNode[];
}

/** Returns the file's statements, as a block that holds the rest. */
export function statementTree(ts: Ts, file: TS.SourceFile): StatementBlock {
  const lineOf = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1;
  const list = (statements: readonly TS.Statement[], body: boolean): StatementBlock => ({
    body,
    statements: statements.map(statement),
  });
  const statement = (node: TS.Statement): StatementNode => ({
    start: lineOf(node.getStart(file)),
    end: lineOf(node.getEnd()),
    blocks: ts.isBlock(node) ? [list(node.statements, false)] : nested(node),
  });
  // the blocks in the node's expressions and clauses, down to the next statements; the worker's files may not have
  // parent nodes set yet
  const nested = (node: TS.Node): StatementBlock[] => {
    const blocks: StatementBlock[] = [];
    ts.forEachChild(node, (child) => {
      if (ts.isBlock(child)) {
        blocks.push(list(child.statements, ts.isFunctionLike(node)));
      } else if (ts.isCaseClause(child) || ts.isDefaultClause(child)) {
        blocks.push(list(child.statements, false));
      } else if (ts.isStatement(child)) {
        // e.g. an if's branch without braces
        blocks.push(list([child], false));
      } else {
        blocks.push(...nested(child));
      }
    });
    return blocks;
  };
  return list(file.statements, true);
}

/** Returns the innermost statement holding the line, if any. */
export function statementAt(tree: StatementBlock, line: number): StatementNode | null {
  const holder = tree.statements.find((statement) => statement.start <= line && line <= statement.end);
  if (holder === undefined) {
    return null;
  }
  for (const block of holder.blocks) {
    const inner = statementAt(block, line);
    if (inner !== null) {
      return inner;
    }
  }
  return holder;
}
