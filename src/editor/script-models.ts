import type * as monaco from "monaco-editor";
import type { ScriptLibrary } from "../scripts/script-library";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { builtInSource } from "../strategies/sources";
import type { Monaco } from "./monaco-setup";

/** A script's text in the editor. */
export interface ScriptModel {
  readonly model: monaco.editor.ITextModel;
  /** The strategy file a built-in script is declared in, which is read-only. Null for your scripts. */
  readonly builtInFile: string | null;
  /** The line the script's declaration starts on. */
  readonly line: number;
}

/** Keeps one model per script, so unsaved edits stay when another seat is shown. */
export class ScriptModels {
  private readonly models = new Map<string, Promise<ScriptModel>>();

  constructor(
    private readonly monaco: Monaco,
    private readonly library: ScriptLibrary,
  ) {}

  get(info: ScriptInfo): Promise<ScriptModel> {
    let model = this.models.get(info.id);
    if (model === undefined) {
      model = this.load(info);
      this.models.set(info.id, model);
    }
    return model;
  }

  private async load(info: ScriptInfo): Promise<ScriptModel> {
    const yours = this.library.userScript(info);
    if (yours !== undefined) {
      const uri = this.monaco.Uri.file(`/scripts/${info.id}.ts`);
      return { model: this.model(uri, yours.source), builtInFile: null, line: 1 };
    }
    const { file, text, start } = await builtInSource(info.id);
    const uri = this.monaco.Uri.file(`/built-in/${file}`);
    return { model: this.model(uri, text), builtInFile: file, line: text.slice(0, start).split("\n").length };
  }

  // several built-in scripts share a file, and so a model
  private model(uri: monaco.Uri, text: string): monaco.editor.ITextModel {
    return this.monaco.editor.getModel(uri) ?? this.monaco.editor.createModel(text, "typescript", uri);
  }
}
