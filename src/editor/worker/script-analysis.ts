import type * as monaco from "monaco-editor";
import type { Monaco } from "../monaco-setup";
import type { ScriptAnalysis } from "./script-worker";

/** Returns the script worker's methods, with the model synced to the worker. */
export async function scriptAnalysis(monaco: Monaco, model: monaco.editor.ITextModel): Promise<ScriptAnalysis> {
  const workerFor = await monaco.typescript.getTypeScriptWorker();
  // the worker is a ScriptWorker, and Monaco's proxy forwards any method to it
  return (await workerFor(model.uri)) as unknown as ScriptAnalysis;
}
