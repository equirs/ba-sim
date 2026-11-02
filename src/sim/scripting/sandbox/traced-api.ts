import { currentStack, scriptFrames } from "../line-trace";
import type { PlayerApi } from "../player-api";
import type { ScriptSteps } from "../script";
import type { ParamValues, ScriptInfo } from "../script-info";
import { DEFENDER_MEMBERS } from "./members";

type Method = (...args: unknown[]) => unknown;

const STEPS = new Set(Object.entries(DEFENDER_MEMBERS).flatMap(([path, kind]) => (kind === "step" ? [path] : [])));

/** Returns the script info with its scripts given an API that records where they wait. */
export function traced(info: ScriptInfo): ScriptInfo {
  const create = info.create as (values: ParamValues) => (api: PlayerApi) => ScriptSteps;
  return {
    ...info,
    create: (values: ParamValues) => {
      const script = create(values);
      return (api: PlayerApi) => script(tracedApi(api));
    },
  } as ScriptInfo;
}

// API methods run on the API itself, since a proxy can't reach its # fields
function tracedApi(api: PlayerApi): PlayerApi {
  let steps = 0;
  return new Proxy(api, {
    get: (target, key) => {
      const value: unknown = Reflect.get(target, key, target);
      if (typeof value !== "function") {
        return value;
      }
      const method = (value as Method).bind(target);
      if (typeof key !== "string" || !STEPS.has(key)) {
        return method;
      }
      return (...args: unknown[]) => recordWaits(target, method(...args) as ScriptSteps<unknown>, ++steps);
    },
  });
}

// the script's frames stay put while one step waits, so reading the stack once per step is enough
function* recordWaits<T>(api: PlayerApi, steps: ScriptSteps<T>, step: number): ScriptSteps<T> {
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
