import { watchKey } from "./storage-events";

const STORAGE_KEY = "ba-sim.scripts";

/** The sources of your scripts, saved in this browser only. */
export class ScriptStore {
  constructor(private readonly storage: Storage | null) {}

  sources(): string[] {
    try {
      const saved: unknown = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? "[]");
      return Array.isArray(saved) ? saved.filter((source): source is string => typeof source === "string") : [];
    } catch {
      return [];
    }
  }

  /** Calls the listener when another window saves scripts. */
  watch(listener: () => void): void {
    watchKey(STORAGE_KEY, listener);
  }

  save(sources: readonly string[]): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(sources));
    } catch {
      // e.g. storage full or blocked; the scripts stay loaded until the page closes
    }
  }
}
