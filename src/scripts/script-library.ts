import type { ScriptInfo } from "../sim/scripting/script-info";
import { SCRIPTS } from "../strategies/catalog";
import type { ScriptStore } from "./script-store";

/** One of your scripts, or why it didn't load. */
export interface UserScript {
  readonly source: string;
  readonly info: ScriptInfo | null;
  readonly error: string | null;
}

/** Loads one of your scripts from its source. Throws if it doesn't load. */
export type Loader = (source: string) => ScriptInfo;

/**
 * The built-in scripts and yours. Yours run natively in dev builds and in the sandbox otherwise, which loads only once
 * you have a script.
 */
export class ScriptLibrary {
  private scripts: UserScript[] = [];
  private readonly listeners: (() => void)[] = [];

  private constructor(
    private readonly store: ScriptStore,
    private readonly builtIns: readonly ScriptInfo[],
    private loader: Loader | null,
  ) {}

  /** Loads your saved scripts, alongside the built-in ones given (e.g. loaded from their sources). */
  static async load(store: ScriptStore, builtIns: readonly ScriptInfo[] = SCRIPTS): Promise<ScriptLibrary> {
    const sources = store.sources();
    const library = new ScriptLibrary(store, builtIns, sources.length > 0 ? await userScriptLoader() : null);
    library.scripts = sources.map((source) => library.compile(source));
    return library;
  }

  get user(): readonly UserScript[] {
    return this.scripts;
  }

  /** Returns every script that loaded, built-in ones first. */
  all(): ScriptInfo[] {
    return [...this.builtIns, ...this.scripts.flatMap((script) => (script.info === null ? [] : [script.info]))];
  }

  /** Returns your script with the info, or undefined for a built-in one. */
  userScript(info: ScriptInfo): UserScript | undefined {
    return this.scripts.find((script) => script.info === info);
  }

  byId(id: string): ScriptInfo | undefined {
    return this.all().find((info) => info.id === id);
  }

  /** Returns the info of the script the source loads, without adding it. Throws if it doesn't load. */
  async check(source: string): Promise<ScriptInfo> {
    return (await this.with(source)).info;
  }

  /** Adds a script, replacing yours with the same id. Throws if it doesn't load or a built-in script has its id. */
  async add(source: string): Promise<ScriptInfo> {
    const { info, scripts } = await this.with(source);
    this.update(scripts);
    return info;
  }

  /**
   * Adds a script another window just saved, without saving it again over that window's other changes. The storage
   * event that follows brings the rest.
   */
  async accept(source: string): Promise<ScriptInfo> {
    const { info, scripts } = await this.with(source);
    this.scripts = scripts;
    this.listeners.forEach((listener) => listener());
    return info;
  }

  /** Loads the saved scripts again, e.g. after another window saved some. Unchanged ones keep their info. */
  async reload(): Promise<void> {
    const sources = this.store.sources();
    if (sources.join("\0") === this.scripts.map((script) => script.source).join("\0")) {
      return;
    }
    if (sources.length > 0) {
      this.loader ??= await userScriptLoader();
    }
    const known = new Map(this.scripts.map((script) => [script.source, script]));
    this.scripts = sources.map((source) => known.get(source) ?? this.compile(source));
    this.listeners.forEach((listener) => listener());
  }

  remove(script: UserScript): void {
    this.update(this.scripts.filter((kept) => kept !== script));
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  // returns your scripts with the source added, in place of yours with the same id
  private async with(source: string): Promise<{ info: ScriptInfo; scripts: UserScript[] }> {
    this.loader ??= await userScriptLoader();
    const { info, error } = this.compile(source);
    if (info === null) {
      throw new Error(error!);
    }
    if (this.builtIns.some((builtIn) => builtIn.id === info.id)) {
      throw new Error(`A built-in script already has the id "${info.id}"`);
    }
    const added = { source, info, error: null };
    const at = this.scripts.findIndex((script) => script.info?.id === info.id);
    const scripts = at < 0 ? [...this.scripts, added] : this.scripts.map((script, i) => (i === at ? added : script));
    return { info, scripts };
  }

  private update(scripts: UserScript[]): void {
    this.scripts = scripts;
    this.store.save(scripts.map((script) => script.source));
    this.listeners.forEach((listener) => listener());
  }

  private compile(source: string): UserScript {
    try {
      return { source, info: this.loader!(source), error: null };
    } catch (error) {
      return { source, info: null, error: error instanceof Error ? error.message : String(error) };
    }
  }
}

/** Returns the loader for your scripts: native in dev builds, which alone include it, and the sandbox otherwise. */
export async function userScriptLoader(): Promise<Loader> {
  if (import.meta.env.DEV) {
    const { loadNativeScript } = await import("../sim/scripting/sandbox/native-script");
    return loadNativeScript;
  }
  const { loadSandbox } = await import("../sim/scripting/sandbox/sandbox");
  const sandbox = await loadSandbox();
  return (source) => sandbox.script(source);
}
