// fetched the first time a built-in script is viewed
const FILES = import.meta.glob<string>(["./*.ts", "!./*.test.ts"], { query: "?raw", import: "default" });

/** A script's source text, and the offset where its declaration starts. */
export interface ScriptSource {
  readonly file: string;
  readonly text: string;
  readonly start: number;
}

/** Returns the strategy file that declares the built-in script. Throws if no file has its `id` line. */
export async function builtInSource(id: string): Promise<ScriptSource> {
  const idLine = `id: ${JSON.stringify(id)},`;
  for (const [path, load] of Object.entries(FILES)) {
    const text = await load();
    const at = text.indexOf(idLine);
    if (at >= 0) {
      return { file: path.replace("./", ""), text, start: declarationStart(text, at) };
    }
  }
  throw new Error(`No strategy file declares the script "${id}"`);
}

// the blank line before the export, so its doc comment shows too
function declarationStart(text: string, idAt: number): number {
  const exportAt = text.lastIndexOf("\nexport ", idAt);
  const blankAt = text.lastIndexOf("\n\n", exportAt);
  return blankAt < 0 ? 0 : blankAt + 2;
}
