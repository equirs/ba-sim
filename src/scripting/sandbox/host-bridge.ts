import type { QuickJSContext, QuickJSHandle, VmCallResult } from "quickjs-emscripten-core";
import type { MemberKind, Members } from "./members";

type Method = (...args: unknown[]) => unknown;

/**
 * Gives the sandbox's guest program its `__host` object, which reaches the API object only through the listed members.
 * Calls back into the guest with `callGuest`, for functions the script passed as arguments.
 */
export function installHost(
  vm: QuickJSContext,
  api: object | null,
  members: Members,
  callGuest: (name: string, ...args: string[]) => string,
): void {
  const steps = new Map<number, Generator>();
  let nextStep = 0;
  const member = (path: string, kind: MemberKind): [object, unknown] => {
    if (api === null || !Object.hasOwn(members, path) || members[path] !== kind) {
      throw new Error(`Scripts can't reach ${path} that way`);
    }
    const keys = path.split(".");
    const owner = keys.slice(0, -1).reduce<object>((object, key) => (object as Record<string, object>)[key]!, api);
    return [owner, (owner as Record<string, unknown>)[keys.at(-1)!]];
  };
  const decode = (json: string): unknown[] =>
    (JSON.parse(json) as unknown[]).map((arg) =>
      isFunctionMarker(arg)
        ? (...args: unknown[]) => unwrap(callGuest("__callFn", String(arg.__fn), JSON.stringify(args)))
        : arg,
    );
  const call = (path: string, json: string): string => {
    const [owner, method] = member(path, isAct(members, path) ? "act" : "read");
    return wrap((method as Method).apply(owner, decode(json)));
  };
  const functions: Record<string, (...args: string[]) => string> = {
    get: (path) => wrap(member(path, "get")[1]),
    call,
    start: (path, json) => {
      const [owner, method] = member(path, "step");
      steps.set(nextStep, (method as (...args: unknown[]) => Generator).apply(owner, decode(json)));
      return String(nextStep++);
    },
    next: (id) => {
      const next = steps.get(Number(id))!.next();
      return JSON.stringify({ done: next.done === true, value: next.value });
    },
    end: (id) => {
      steps.get(Number(id))?.return(undefined);
      steps.delete(Number(id));
      return "null";
    },
  };
  const host = vm.newObject();
  for (const [name, fn] of Object.entries(functions)) {
    const handle = vm.newFunction(name, (...args: QuickJSHandle[]) =>
      hostCall(vm, () => fn(...args.map((arg) => vm.getString(arg)))),
    );
    vm.setProp(host, name, handle);
    handle.dispose();
  }
  vm.setProp(vm.global, "__host", host);
  host.dispose();
}

// a host error becomes the guest's, so the script sees it thrown where it called
function hostCall(vm: QuickJSContext, body: () => string): QuickJSHandle | VmCallResult<QuickJSHandle> {
  try {
    return vm.newString(body());
  } catch (error) {
    return { error: vm.newError(error instanceof Error ? error.message : String(error)) };
  }
}

// a value as JSON that keeps undefined apart from null, which plain JSON turns undefined into
function wrap(value: unknown): string {
  return JSON.stringify({ value });
}

function unwrap(json: string): unknown {
  return (JSON.parse(json) as { value?: unknown }).value;
}

function isAct(members: Members, path: string): boolean {
  return Object.hasOwn(members, path) && members[path] === "act";
}

function isFunctionMarker(value: unknown): value is { __fn: number } {
  return typeof value === "object" && value !== null && Number.isInteger((value as { __fn?: unknown }).__fn);
}
