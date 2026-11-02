import type { LineTrace, LineWait } from "../../sim/scripting/line-trace";
import type { StatementBlock, StatementNode } from "./statement-tree";

/** A script's lines at a tick, by the first line of their statements. */
export interface LineMarks {
  /** The tick each line last finished on. */
  readonly finished: ReadonlyMap<number, number>;
  /** The lines the script waits on, one per function it's in. */
  readonly waiting: readonly number[];
}

/** A statement, as its place in a block. */
interface Level {
  readonly block: StatementBlock;
  readonly index: number;
}

/**
 * Returns the marks of the script's lines once the tick has finished. A line finishes on the tick its step returns, and
 * the statements around it run with it. A statement inside another one only counts as run if the script waited in that
 * statement too, so a branch the script may have skipped stays unmarked.
 */
export function lineMarks(trace: LineTrace, tick: number, tree: StatementBlock): LineMarks {
  const marks = new Marks(tree);
  const waits = trace.waits.filter((wait) => wait.tick <= tick);
  const first = waits[0];
  if (first !== undefined) {
    first.lines.forEach((line) => marks.before(marks.chain(line), 0, first.tick));
  }
  waits.forEach((wait, i) => {
    const previous = waits[i - 1];
    if (previous !== undefined && previous.step !== wait.step) {
      marks.transition(previous, wait);
    }
  });
  const { end } = trace;
  const last = waits.at(-1);
  if (end === null || end.tick > tick) {
    return { finished: marks.finished, waiting: last?.lines.map((line) => marks.lineOf(marks.chain(line))) ?? [] };
  }
  if (end.how === "finished" && last !== undefined) {
    last.lines.forEach((line) => marks.returned(marks.chain(line), end.tick));
  }
  return { finished: marks.finished, waiting: [] };
}

/** The finished lines so far, marked as the script moves from wait to wait. */
class Marks {
  readonly finished = new Map<number, number>();

  constructor(private readonly tree: StatementBlock) {}

  /** Marks what ran between the waits, on the later one's tick. */
  transition(from: LineWait, to: LineWait): void {
    const shared = sharedFrames(from.lines, to.lines);
    if (shared < 0) {
      return;
    }
    // frames the script returned from, innermost first
    for (let i = from.lines.length - 1; i > shared; i--) {
      this.returned(this.chain(from.lines[i]!), to.tick);
    }
    const left = this.chain(from.lines[shared]!);
    this.mark(left.at(-1), to.tick);
    this.between(left, this.chain(to.lines[shared]!), to.tick);
    // frames the script called into
    to.lines.slice(shared + 1).forEach((line) => this.before(this.chain(line), 0, to.tick));
  }

  /** Marks a frame's statement and the rest of its function, which ran until the function returned. */
  returned(chain: readonly Level[], tick: number): void {
    this.mark(chain.at(-1), tick);
    this.after(chain, 0, tick);
  }

  /** Marks the statements before the chain's, from the level down. */
  before(chain: readonly Level[], from: number, tick: number): void {
    for (const { block, index } of chain.slice(from)) {
      block.statements.slice(0, index).forEach((statement) => this.finished.set(statement.start, tick));
    }
  }

  /** Returns the first line of the chain's innermost statement. */
  lineOf(chain: readonly Level[]): number {
    const level = chain.at(-1);
    return level === undefined ? 0 : level.block.statements[level.index]!.start;
  }

  /**
   * Returns the statements holding the line, outermost first, from the body of the innermost function holding it. A
   * function on the line's first line is a callback (e.g. a `waitUntil` condition) rather than the frame's function.
   */
  chain(line: number): Level[] {
    const chain: Level[] = [];
    let block: StatementBlock | undefined = this.tree;
    while (block !== undefined) {
      const index = block.statements.findIndex((statement) => statement.start <= line && line <= statement.end);
      if (index < 0) {
        break;
      }
      chain.push({ block, index });
      const holder: StatementNode = block.statements[index]!;
      block = holder.blocks.find((inner) => (!inner.body || line > holder.start) && holds(inner, line));
    }
    const levels = chain.map((level) => level.block.body);
    return chain.slice(Math.max(levels.lastIndexOf(true), 0));
  }

  // marks the statements after the chain's, from the innermost level up to the level
  private after(chain: readonly Level[], to: number, tick: number): void {
    for (const { block, index } of chain.slice(to).reverse()) {
      block.statements.slice(index + 1).forEach((statement) => this.finished.set(statement.start, tick));
    }
  }

  // marks the statements that ran from one wait to the next in the same function
  private between(left: readonly Level[], right: readonly Level[], tick: number): void {
    let depth = 0;
    while (depth < Math.min(left.length, right.length) && sameLevel(left[depth]!, right[depth]!)) {
      depth++;
    }
    if (depth === left.length || depth === right.length) {
      return;
    }
    const from = left[depth]!;
    const to = right[depth]!;
    if (from.block !== to.block) {
      this.after(left, depth, tick);
      this.before(right, depth, tick);
      return;
    }
    this.after(left, depth + 1, tick);
    const { statements } = from.block;
    // a later statement runs forward to it, and an earlier one goes around a loop
    const ran =
      to.index > from.index
        ? statements.slice(from.index + 1, to.index)
        : [...statements.slice(from.index + 1), ...statements.slice(0, to.index)];
    ran.forEach((statement) => this.finished.set(statement.start, tick));
    this.before(right, depth + 1, tick);
  }

  private mark(level: Level | undefined, tick: number): void {
    if (level !== undefined) {
      this.finished.set(level.block.statements[level.index]!.start, tick);
    }
  }
}

// returns the deepest frame both waits are in, or -1 if either has none
function sharedFrames(from: readonly number[], to: readonly number[]): number {
  let same = 0;
  while (same < Math.min(from.length, to.length) && from[same] === to[same]) {
    same++;
  }
  return Math.min(same, from.length - 1, to.length - 1);
}

function holds(block: StatementBlock, line: number): boolean {
  return block.statements.some((statement) => statement.start <= line && line <= statement.end);
}

function sameLevel(a: Level, b: Level): boolean {
  return a.block === b.block && a.index === b.index;
}
