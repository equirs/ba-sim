/** A stack frame in a script's source or in a "ba-sim" file. */
export interface Frame {
  /** The "ba-sim" file (e.g. "strats/defender/tordont.ts"), or null for the script's own source. */
  readonly file: string | null;
  /** The line, from 1. */
  readonly line: number;
}

/** Where a script started waiting on a step after a tick: its frames on the stack, outermost first. */
export interface LineWait {
  readonly tick: number;
  readonly frames: readonly Frame[];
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

/** Starts the URL the loaders name a "ba-sim" file's stack frames by, before its path (e.g. "ba-sim/core/tile.ts"). */
export const MODULE_URL_PREFIX = "ba-sim/";

// both loaders run compiled code inside Function's wrapper, which adds two lines; sucrase keeps the source's lines
const WRAPPER_LINES = 2;
// a frame in a loaded script's code, which V8 and SpiderMonkey name after the Function call that made it, and QuickJS
// <input>; other code (e.g. a devtools console) can run as <anonymous> too
const SCRIPT_FRAME = /(?:\(eval at .*, <anonymous>| line \d+ > Function|<input>):(\d+):\d+/;
// a frame in a "ba-sim" file, which the loaders name by its URL
const MODULE_FRAME = new RegExp(`[\\s(@]${MODULE_URL_PREFIX}([\\w/-]+\\.ts):(\\d+):\\d+`);
// deep enough for the script's frames under the API's and the helpers'
const STACK_LIMIT = 64;

/** Returns the script's and the "ba-sim" files' frames in an error's stack, outermost first. */
export function scriptFrames(stack: string): Frame[] {
  return stack.split("\n").flatMap(frameOf).reverse();
}

/** Returns the innermost frame of the script's own source in an error's stack, if any. */
export function scriptLine(stack: string): number | null {
  const own = scriptFrames(stack).filter((frame) => frame.file === null);
  return own.at(-1)?.line ?? null;
}

function frameOf(text: string): Frame[] {
  const script = SCRIPT_FRAME.exec(text);
  if (script !== null) {
    return [{ file: null, line: Number(script[1]) - WRAPPER_LINES }];
  }
  const module = MODULE_FRAME.exec(text);
  return module === null ? [] : [{ file: module[1]!, line: Number(module[2]) - WRAPPER_LINES }];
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
