import {
  DefaultIntrinsics,
  newQuickJSWASMModuleFromVariant,
  shouldInterruptAfterDeadline,
  type QuickJSContext,
  type QuickJSHandle,
  type QuickJSRuntime,
  type QuickJSWASMModule,
} from "quickjs-emscripten-core";
import { scriptFrames } from "../run/line-trace";
import type { PlayerApi } from "../api/player-api";
import type { ScriptSteps } from "../script";
import type { ParamValues, ScriptInfo } from "../script-info";
import { checkCommands } from "./command-check";
import { checkMetadata, compileScript, type ScriptMetadata } from "./compile";
import { guestPrograms } from "./guest-source";
import { installHost } from "./host-bridge";
import { roleMembers, type Members } from "./members";

const MEMORY_LIMIT = 32 * 1024 * 1024;
const STACK_LIMIT = 512 * 1024;
// how long a script may run between two ticks before it's stopped as stuck
const TICK_BUDGET_MS = 100;
// loading also runs the "ba-sim" module's code, and isn't one of the script's ticks
const LOAD_BUDGET_MS = 1000;

let loading: Promise<Sandbox> | null = null;

/** Loads QuickJS once, the first time a shared script needs it. */
export function loadSandbox(): Promise<Sandbox> {
  loading ??= newQuickJSWASMModuleFromVariant(import("@jitl/quickjs-wasmfile-release-sync")).then(
    (quickjs) => new Sandbox(quickjs),
  );
  return loading;
}

/**
 * Runs shared scripts in QuickJS, where they reach only the script API: no network, storage, page or sim objects.
 * Each run gets a fresh context without `Date` and with a seeded `Math.random`, so rewinds replay the same.
 */
export class Sandbox {
  constructor(private readonly quickjs: QuickJSWASMModule) {}

  /** Loads a TypeScript script module. Throws if it doesn't compile or its default export isn't a script info. */
  script(source: string): ScriptInfo {
    const code = compileScript(source);
    const session = new Session(this.quickjs, code, {}, null);
    let metadata: ScriptMetadata;
    try {
      metadata = checkMetadata(JSON.parse(session.call("__meta")));
    } finally {
      session.dispose();
    }
    const members = roleMembers(metadata.role);
    const run = (api: PlayerApi, values: ParamValues) => this.play(code, members, values, api);
    return { ...metadata, run } as unknown as ScriptInfo;
  }

  private *play(code: string, members: Members, values: ParamValues, api: PlayerApi): ScriptSteps {
    let session: Session | null = null;
    try {
      session = new Session(this.quickjs, code, members, api);
      session.call("__start", JSON.stringify(values));
      for (;;) {
        const { done, value, waited } = JSON.parse(session.call("__step")) as Step;
        if (done) {
          return;
        }
        if (waited !== null) {
          api.waits.push({ tick: api.tick, frames: scriptFrames(waited.stack), step: waited.step });
        }
        yield checkCommands(value);
      }
    } finally {
      session?.dispose();
    }
  }
}

/** What a guest's `__step` returns. */
interface Step {
  readonly done: boolean;
  readonly value: unknown;
  readonly waited: { readonly stack: string; readonly step: number } | null;
}

/** A script's own QuickJS runtime and context, with the guest program loaded. */
class Session {
  private readonly runtime: QuickJSRuntime;
  private readonly vm: QuickJSContext;
  // calls into the guest under way, which a callback from the host nests
  private depth = 0;

  constructor(quickjs: QuickJSWASMModule, code: string, members: Members, api: PlayerApi | null) {
    this.runtime = quickjs.newRuntime();
    this.runtime.setMemoryLimit(MEMORY_LIMIT);
    this.runtime.setMaxStackSize(STACK_LIMIT);
    this.vm = this.runtime.newContext({ intrinsics: { ...DefaultIntrinsics, Date: false } });
    try {
      installHost(this.vm, api, members, (name, ...args) => this.call(name, ...args));
      // the first call compiles every "ba-sim" file, which shouldn't count against the script
      const programs = guestPrograms(members, code);
      this.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + LOAD_BUDGET_MS));
      for (const program of programs) {
        this.unwrap(() => this.vm.evalCode(program.code, program.file)).dispose();
      }
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  /** Calls a guest hook with string arguments and returns its string result. */
  call(name: string, ...args: string[]): string {
    const { vm } = this;
    // nested calls share the deadline of the outer one, so a tick's work has one budget
    if (this.depth === 0) {
      this.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + TICK_BUDGET_MS));
    }
    const fn = vm.getProp(vm.global, name);
    const handles = args.map((arg) => vm.newString(arg));
    this.depth++;
    try {
      const result = this.unwrap(() => vm.callFunction(fn, vm.undefined, ...handles));
      const value = vm.typeof(result) === "string" ? vm.getString(result) : "null";
      result.dispose();
      return value;
    } finally {
      this.depth--;
      fn.dispose();
      handles.forEach((handle) => handle.dispose());
    }
  }

  dispose(): void {
    this.vm.dispose();
    this.runtime.dispose();
  }

  // turns a guest exception into a host error naming its type, e.g. "TypeError: not a function"
  private unwrap(run: () => Parameters<QuickJSContext["unwrapResult"]>[0]): QuickJSHandle {
    try {
      return this.vm.unwrapResult(run()) as QuickJSHandle;
    } catch (error) {
      const cause = (error as { cause?: GuestError }).cause;
      throw typeof cause === "object" && cause !== null ? hostError(cause) : error;
    }
  }
}

interface GuestError {
  readonly name?: string;
  readonly message?: string;
  readonly stack?: string;
}

// keeps the guest's stack, which holds the script's line, and names the error's type unless it's a plain Error
function hostError({ name, message, stack }: GuestError): Error {
  const error = new Error(name === undefined || name === "Error" ? message : `${name}: ${message}`);
  error.stack = `Error: ${error.message}\n${stack ?? ""}`;
  return error;
}
