import { scriptLines } from "./line-trace";

/** An error that stopped a script. */
export interface ScriptFailure {
  readonly message: string;
  /** The last tick that finished when the script threw. */
  readonly tick: number;
  /** The line of the script's source it threw on, if the error came from a loaded script's code. */
  readonly line: number | null;
}

/** Returns the failure for an error a script threw, e.g. "TypeError: x is undefined". */
export function scriptFailure(error: unknown, tick: number): ScriptFailure {
  if (!(error instanceof Error)) {
    return { message: String(error), tick, line: null };
  }
  return {
    message: error.name === "Error" ? error.message : `${error.name}: ${error.message}`,
    tick,
    line: scriptLines(error.stack ?? "").at(-1) ?? null,
  };
}
