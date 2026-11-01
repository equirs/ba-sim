import type { ScriptInfo } from "../sim/scripting/script-info";
import { SCRIPTS } from "../strategies/catalog";
import type { ScriptStore } from "./script-store";

/** One of your scripts, or why it didn't load. */
export interface UserScript {
  readonly source: string;
  readonly info: ScriptInfo | null;
  readonly error: string | null;
}

type Loader = (source: string) => ScriptInfo;

/**
 * The built-in scripts and yours. Yours run natively in dev builds and in the sandbox otherwise, which loads only once
 * you have a script.
 */
export class ScriptLibrary {
  private scripts: UserScript[] = [];
  private readonly listeners: (() => void)[] = [];

  private constructor(
    private readonly store: ScriptStore,
    private loader: Loader | null,
  ) {}

  /** Loads your saved scripts. */
  static async load(store: ScriptStore): Promise<ScriptLibrary> {
    const sources = store.sources();
    const library = new ScriptLibrary(store, sources.length > 0 ? await loader() : null);
    library.scripts = sources.map((source) => library.compile(source));
    return library;
  }

  get user(): readonly UserScript[] {
    return this.scripts;
  }

  /** Returns every script that loaded, built-in ones first. */
  all(): ScriptInfo[] {
    return [...SCRIPTS, ...this.scripts.flatMap((script) => (script.info === null ? [] : [script.info]))];
  }

  /** Returns your script with the info, or undefined for a built-in one. */
  userScript(info: ScriptInfo): UserScript | undefined {
    return this.scripts.find((script) => script.info === info);
  }

  byId(id: string): ScriptInfo | undefined {
    return this.all().find((info) => info.id === id);
  }

  /** Adds a script, replacing yours with the same id. Throws if it doesn't load or a built-in script has its id. */
  async add(source: string): Promise<ScriptInfo> {
    this.loader ??= await loader();
    const { info, error } = this.compile(source);
    if (info === null) {
      throw new Error(error!);
    }
    if (SCRIPTS.some((builtIn) => builtIn.id === info.id)) {
      throw new Error(`A built-in script already has the id "${info.id}"`);
    }
    const kept = this.scripts.filter((script) => script.info?.id !== info.id);
    this.update([...kept, { source, info, error: null }]);
    return info;
  }

  remove(script: UserScript): void {
    this.update(this.scripts.filter((kept) => kept !== script));
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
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

// only dev builds include the native loader
async function loader(): Promise<Loader> {
  if (import.meta.env.DEV) {
    const { loadNativeScript } = await import("../sim/scripting/sandbox/native-script");
    return loadNativeScript;
  }
  const { loadSandbox } = await import("../sim/scripting/sandbox/sandbox");
  const sandbox = await loadSandbox();
  return (source) => sandbox.script(source);
}
