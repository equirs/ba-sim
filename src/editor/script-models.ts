import type * as monaco from "monaco-editor";
import type { FailureReport } from "../scripts/editor-channel";
import type { ScriptLibrary, UserScript } from "../scripts/script-library";
import { waveSeconds } from "../sim/schedule";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { builtInSource } from "../strategies/sources";
import type { Monaco } from "./monaco-setup";

/** A script's text in the editor. */
export interface ScriptModel {
  /** The script's id, or null for one of yours that didn't load. */
  readonly id: string | null;
  /** Your saved script, null for a built-in one. */
  readonly yours: UserScript | null;
  readonly model: monaco.editor.ITextModel;
  /** The strategy file a built-in script is declared in, which is read-only. Null for your scripts. */
  readonly builtInFile: string | null;
  /** The line the script's declaration starts on. */
  readonly line: number;
}

// marks errors that stopped a script in the game window, per script, since built-in ones share a file's model
const RUNTIME = "runtime:";

/** Keeps one model per script, so unsaved edits stay when another seat is shown. */
export class ScriptModels {
  private readonly models = new Map<string, Promise<ScriptModel>>();
  private readonly loaded = new Map<string, ScriptModel>();
  private readonly broken = new Map<UserScript, ScriptModel>();
  private brokenCount = 0;
  private failures: readonly FailureReport[] = [];

  constructor(
    private readonly monaco: Monaco,
    private readonly library: ScriptLibrary,
  ) {}

  get(info: ScriptInfo): Promise<ScriptModel> {
    let model = this.models.get(info.id);
    if (model === undefined) {
      model = this.load(info).then((loaded) => {
        this.loaded.set(info.id, loaded);
        this.markFailures(loaded);
        return loaded;
      });
      this.models.set(info.id, model);
    }
    return model;
  }

  /** Returns the model for your script that didn't load, which has no id. */
  getBroken(script: UserScript): ScriptModel {
    let broken = this.broken.get(script);
    if (broken === undefined) {
      const uri = this.monaco.Uri.file(`/scripts/didnt-load-${++this.brokenCount}.ts`);
      broken = { id: null, yours: script, model: this.model(uri, script.source), builtInFile: null, line: 1 };
      this.broken.set(script, broken);
    }
    return broken;
  }

  /** Returns whether your script's model differs from its saved source. */
  isUnsaved({ id, yours, model }: ScriptModel): boolean {
    const saved = id === null ? yours : this.library.user.find((script) => script.info?.id === id);
    return saved !== undefined && saved !== null && model.getValue() !== saved.source;
  }

  hasUnsaved(): boolean {
    return [...this.loaded.values(), ...this.broken.values()].some((loaded) => this.isUnsaved(loaded));
  }

  /** Drops the script's model, e.g. after it was deleted or saved under another id. */
  forget({ id, yours, model }: ScriptModel): void {
    model.dispose();
    if (id === null) {
      this.broken.delete(yours!);
    } else {
      this.loaded.delete(id);
      this.models.delete(id);
    }
  }

  /** Marks the errors that stopped scripts in the game window on their lines, replacing the last ones. */
  setFailures(failures: readonly FailureReport[]): void {
    this.failures = failures;
    this.loaded.forEach((loaded) => this.markFailures(loaded));
  }

  private markFailures({ id, model, line }: ScriptModel): void {
    const markers = this.failures
      .filter((failure) => failure.scriptId === id)
      .map((failure): monaco.editor.IMarkerData => {
        const at = Math.min(failure.line ?? line, model.getLineCount());
        return {
          severity: this.monaco.MarkerSeverity.Error,
          message: `Stopped the script at ${waveSeconds(failure.tick).toFixed(1)}: ${failure.message}`,
          startLineNumber: at,
          startColumn: 1,
          endLineNumber: at,
          endColumn: model.getLineMaxColumn(at),
        };
      });
    this.monaco.editor.setModelMarkers(model, RUNTIME + id, markers);
  }

  private async load(info: ScriptInfo): Promise<ScriptModel> {
    const yours = this.library.userScript(info);
    if (yours !== undefined) {
      const uri = this.monaco.Uri.file(`/scripts/${info.id}.ts`);
      return { id: info.id, yours, model: this.model(uri, yours.source), builtInFile: null, line: 1 };
    }
    const { file, text, start } = await builtInSource(info.id);
    const uri = this.monaco.Uri.file(`/built-in/${file}`);
    const line = text.slice(0, start).split("\n").length;
    return { id: info.id, yours: null, model: this.model(uri, text), builtInFile: file, line };
  }

  // several built-in scripts share a file, and so a model
  private model(uri: monaco.Uri, text: string): monaco.editor.ITextModel {
    return this.monaco.editor.getModel(uri) ?? this.monaco.editor.createModel(text, "typescript", uri);
  }
}
