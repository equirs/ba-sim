/** An error that stopped a script. */
export interface ScriptFailure {
  readonly message: string;
  /** The last tick that finished when the script threw. */
  readonly tick: number;
  /** The line of the script's source it threw on, if the error came from a loaded script's code. */
  readonly line: number | null;
}

// both loaders run the compiled module with Function, whose wrapper adds two lines; sucrase keeps the source's lines
const WRAPPER_LINES = 2;
// a frame in a loaded script's code, which V8 names <anonymous> and QuickJS <input>
const SCRIPT_FRAME = /(?:<anonymous>|<input>):(\d+):\d+/;

/** Returns the failure for an error a script threw, e.g. "TypeError: x is undefined". */
export function scriptFailure(error: unknown, tick: number): ScriptFailure {
  if (!(error instanceof Error)) {
    return { message: String(error), tick, line: null };
  }
  const frame = SCRIPT_FRAME.exec(error.stack ?? "");
  return {
    message: error.name === "Error" ? error.message : `${error.name}: ${error.message}`,
    tick,
    line: frame === null ? null : Number(frame[1]) - WRAPPER_LINES,
  };
}
