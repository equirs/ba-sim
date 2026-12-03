// fetched the first time a built-in script is viewed
const FILES = import.meta.glob<string>(
  ["./*.ts", "!./*.test.ts", "!./catalog.ts", "!./sources.ts", "!./presets-*.ts"],
  {
    query: "?raw",
    import: "default",
  },
);

/** Returns the source of the built-in script, from the file named after its id. */
export async function builtInSource(id: string): Promise<string> {
  const load = FILES[`./${id}.ts`];
  if (load === undefined) {
    throw new Error(`No strategy file is named after the script "${id}"`);
  }
  return load();
}
