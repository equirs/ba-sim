import { currentStack, scriptFrames } from "../run/line-trace";
import type { PlayerApi } from "../api/player-api";
import type { ScriptSteps } from "../script";
import type { ParamValues, ScriptInfo } from "../script-info";
import { STEP_METHODS } from "./members";

type Method = (...args: unknown[]) => unknown;

/** Returns the error for an API step a script called without `yield*`. */
export function missingYieldStar(method: string): string {
  return `Missing yield* before ${method}(), so it never ran`;
}

/**
 * Returns the script info with its script given an API that records where it waits. The script fails on the line of an
 * API step it calls without `yield*`.
 */
export function traced(info: ScriptInfo): ScriptInfo {
  // a script's run takes the API of its own role
  const run = info.run.bind(info) as unknown as (api: PlayerApi, values: ParamValues) => ScriptSteps;
  return {
    ...info,
    run: (api: PlayerApi, values: ParamValues) => {
      const unstarted = new Set<Error>();
      return failOnUnstarted(run(tracedApi(api, unstarted), values), unstarted);
    },
  } as unknown as ScriptInfo;
}

// API methods run on the API itself, since a proxy can't reach its # fields. Each step's error is made when the script
// calls it, so its stack holds the script's line.
function tracedApi(api: PlayerApi, unstarted: Set<Error>): PlayerApi {
  let steps = 0;
  return new Proxy(api, {
    get: (target, key) => {
      const value: unknown = Reflect.get(target, key, target);
      if (typeof value !== "function") {
        return value;
      }
      const method = (value as Method).bind(target);
      if (typeof key !== "string" || !STEP_METHODS.has(key)) {
        return method;
      }
      return (...args: unknown[]) => {
        const error = new Error(missingYieldStar(key));
        unstarted.add(error);
        const started = () => unstarted.delete(error);
        return recordWaits(target, method(...args) as ScriptSteps<unknown>, ++steps, started);
      };
    },
  });
}

// a step that hasn't started by the script's next yield never runs
function* failOnUnstarted(steps: ScriptSteps, unstarted: ReadonlySet<Error>): ScriptSteps {
  try {
    for (;;) {
      const next = steps.next();
      const [error] = unstarted;
      if (error !== undefined) {
        throw error;
      }
      if (next.done === true) {
        return;
      }
      yield next.value;
    }
  } finally {
    steps.return();
  }
}

// the script's frames stay put while one step waits, so reading the stack once per step is enough
function* recordWaits<T>(api: PlayerApi, steps: ScriptSteps<T>, step: number, started: () => void): ScriptSteps<T> {
  started();
  let recorded = false;
  try {
    for (;;) {
      const next = steps.next();
      if (next.done === true) {
        return next.value;
      }
      if (!recorded) {
        api.waits.push({ tick: api.tick, frames: scriptFrames(currentStack()), step });
        recorded = true;
      }
      yield next.value;
    }
  } finally {
    // passes on a stop, e.g. so the step's own cleanup runs
    steps.return(undefined as T);
  }
}
