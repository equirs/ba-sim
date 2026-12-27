import type { Frame, LineTrace, ScriptEnd } from "../../scripting/run/line-trace";

/** The frames that called into a file, outermost first, and that file. */
export interface TraceScope {
  readonly calls: readonly Frame[];
  /** The "ba-sim" file, or null for the script's own source. */
  readonly file: string | null;
}

/** The scope of the script's own source. */
export const SCRIPT_SCOPE: TraceScope = { calls: [], file: null };

/** Where a run in a scope started waiting on a step: the scope's file's lines on the stack, outermost first. */
export interface ScopedWait {
  readonly tick: number;
  readonly lines: readonly number[];
  readonly step: number;
}

/** One run of a scope's code, e.g. a call of a helper, and its end once it has one. */
export interface ScopedTrace {
  readonly waits: readonly ScopedWait[];
  readonly end: ScriptEnd | null;
}

/**
 * Returns the latest run in the scope that started by the tick. A run ends at the first wait outside the scope after
 * it, so calls repeated without a wait in between (e.g. a loop around one call) count as one run.
 */
export function scopedTrace(trace: LineTrace, scope: TraceScope, tick: number): ScopedTrace {
  const waits = trace.waits.map(({ tick, frames, step }) => ({ tick, lines: linesIn(frames, scope), step }));
  const starts = waits.flatMap((wait, i) =>
    wait.lines !== null && wait.tick <= tick && (i === 0 || waits[i - 1]!.lines === null) ? [i] : [],
  );
  const start = starts.at(-1);
  if (start === undefined) {
    return { waits: [], end: null };
  }
  const run: ScopedWait[] = [];
  for (const { tick, lines, step } of waits.slice(start)) {
    if (lines === null) {
      return { waits: run, end: { tick, how: "finished" } };
    }
    run.push({ tick, lines, step });
  }
  return { waits: run, end: trace.end };
}

/**
 * Returns the scope of a call from the scope's file into another file, made on one of the lines (e.g. a statement's),
 * or null if the trace never waited in such a call.
 */
export function calledScope(trace: LineTrace, scope: TraceScope, from: Lines, file: string): TraceScope | null {
  for (const { frames } of trace.waits) {
    if (linesIn(frames, scope) === null) {
      continue;
    }
    // the scope's file can call itself before calling out, directly or through a helper that runs its steps
    for (let i = scope.calls.length; i + 1 < frames.length; i++) {
      const { file: at, line } = frames[i]!;
      if (at === scope.file && frames[i + 1]!.file === file && from.start <= line && line <= from.end) {
        return { calls: frames.slice(0, i + 1), file };
      }
    }
  }
  return null;
}

/** A range of lines, from 1. */
export interface Lines {
  readonly start: number;
  readonly end: number;
}

// Returns the lines of the scope's file below its calls, or null if the stack isn't in the scope. A helper that runs
// steps of the scope's file (e.g. eachTick) leaves those frames under its own.
function linesIn(frames: readonly Frame[], { calls, file }: TraceScope): number[] | null {
  const called = calls.every((call, i) => frames[i]?.file === call.file && frames[i].line === call.line);
  if (!called || frames[calls.length]?.file !== file) {
    return null;
  }
  return frames
    .slice(calls.length)
    .filter((frame) => frame.file === file)
    .map((frame) => frame.line);
}
