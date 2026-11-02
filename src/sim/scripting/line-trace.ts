/** Where a script started waiting on a step after a tick: its own source lines on the stack, outermost first. */
export interface LineWait {
  readonly tick: number;
  readonly lines: readonly number[];
  /** Numbers the API steps the script started. */
  readonly step: number;
}

/** How a script ended: it returned, threw, or was stopped (e.g. when its seat was taken over). */
export type ScriptEnd = { readonly tick: number; readonly how: "finished" | "failed" | "stopped" };

/** The waits of a script's run, and its end once it has one. */
export interface LineTrace {
  readonly waits: readonly LineWait[];
  readonly end: ScriptEnd | null;
}

// both loaders run the compiled module with Function, whose wrapper adds two lines; sucrase keeps the source's lines
const WRAPPER_LINES = 2;
// a frame in a loaded script's code, which V8 and SpiderMonkey name after the Function call that made it, and QuickJS
// <input>; other code (e.g. a devtools console) can run as <anonymous> too
const SCRIPT_FRAME = /(?:\(eval at .*, <anonymous>| line \d+ > Function|<input>):(\d+):\d+/;
// deep enough for the script's frames under the API's and the helpers'
const STACK_LIMIT = 64;

/** Returns the script's source lines in an error's stack, outermost first. */
export function scriptLines(stack: string): number[] {
  return stack
    .split("\n")
    .flatMap((frame) => {
      const match = SCRIPT_FRAME.exec(frame);
      return match === null ? [] : [Number(match[1]) - WRAPPER_LINES];
    })
    .reverse();
}

/** Returns the stack where it's called, with more frames than V8 keeps by default. */
export function currentStack(): string {
  // V8 only, and other engines ignore it
  const errors = Error as { stackTraceLimit?: number | undefined };
  const limit = errors.stackTraceLimit;
  errors.stackTraceLimit = STACK_LIMIT;
  try {
    return new Error().stack ?? "";
  } finally {
    errors.stackTraceLimit = limit;
  }
}
