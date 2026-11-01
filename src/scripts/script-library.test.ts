import { describe, expect, it } from "vitest";
import { SCRIPTS } from "../strategies/catalog";
import { ScriptLibrary } from "./script-library";
import { ScriptStore } from "./script-store";

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => items.delete(key),
    setItem: (key, value) => items.set(key, value),
  };
}

function collector(id: string, name: string): string {
  return `import { teammateScript } from "ba-sim";
export default teammateScript({ id: "${id}", name: "${name}", role: "collector", waves: [5], params: {}, create() {
  return function* (c) { yield* c.wait(1); };
} });`;
}

describe("script library", () => {
  it("adds your scripts after the built-in ones, and keeps them for the next visit", async () => {
    const storage = memoryStorage();
    const library = await ScriptLibrary.load(new ScriptStore(storage));
    await library.add(collector("mine", "Mine"));
    expect(library.all().map((info) => info.id)).toEqual([...SCRIPTS.map((info) => info.id), "mine"]);
    const reloaded = await ScriptLibrary.load(new ScriptStore(storage));
    expect(reloaded.byId("mine")?.name).toBe("Mine");
  });

  it("replaces your script with the same id", async () => {
    const library = await ScriptLibrary.load(new ScriptStore(memoryStorage()));
    await library.add(collector("mine", "Old"));
    await library.add(collector("mine", "New"));
    expect(library.user.map((script) => script.info?.name)).toEqual(["New"]);
  });

  it("refuses a script with a built-in script's id, or one that doesn't load", async () => {
    const library = await ScriptLibrary.load(new ScriptStore(memoryStorage()));
    await expect(library.add(collector(SCRIPTS[0]!.id, "Copy"))).rejects.toThrow(/built-in script already has/);
    await expect(library.add("export default 1;")).rejects.toThrow(/needs an id/);
    expect(library.user).toEqual([]);
  });

  it("keeps a saved script that no longer loads, with the reason, until it's removed", async () => {
    const storage = memoryStorage();
    new ScriptStore(storage).save(["export default 1;"]);
    const library = await ScriptLibrary.load(new ScriptStore(storage));
    expect(library.user[0]!.error).toMatch(/needs an id/);
    library.remove(library.user[0]!);
    expect(new ScriptStore(storage).sources()).toEqual([]);
  });
});
