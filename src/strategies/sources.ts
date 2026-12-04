// fetched the first time a built-in script is viewed
const FILES = import.meta.glob<string>(["./w*/*.ts", "./shared/*.ts", "!./**/*.test.ts"], {
  query: "?raw",
  import: "default",
});

// the loaders by file name, since each strategy file sits in a folder for its wave
const BY_NAME = Object.fromEntries(Object.entries(FILES).map(([path, load]) => [path.split("/").at(-1)!, load]));

/** Returns the source of the built-in script, from the file named after its id. */
export async function builtInSource(id: string): Promise<string> {
  const load = BY_NAME[`${id}.ts`];
  if (load === undefined) {
    throw new Error(`No strategy file is named after the script "${id}"`);
  }
  return load();
}
