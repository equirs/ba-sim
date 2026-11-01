import type * as monaco from "monaco-editor";
import type { EditorChannel, EditorMessage } from "../scripts/editor-channel";
import type { ScriptLibrary } from "../scripts/script-library";
import type { PickStore } from "../scripts/team-picks";
import type { ScriptInfo } from "../sim/scripting/script-info";
import type { Seat } from "../sim/scroll-order";
import { IDLE } from "../ui/script-options";
import type { Monaco } from "./monaco-setup";
import type { ScriptEditor } from "./script-editor";
import type { ScriptModel, ScriptModels } from "./script-models";

/** What saving a script reaches. */
export interface SaveTargets {
  readonly monaco: Monaco;
  readonly library: ScriptLibrary;
  readonly models: ScriptModels;
  readonly picks: PickStore;
  readonly channel: EditorChannel;
}

// marks why a script didn't save
const SAVE = "save";

/**
 * Saves the shown script if it is yours, makes it the selected seat's pick, and asks the game window to play it from
 * the start, back to the tick it shows. A script for another wave picks its wave first.
 */
export class ScriptSaver {
  constructor(
    private readonly targets: SaveTargets,
    private readonly editor: ScriptEditor,
    private readonly status: HTMLElement,
  ) {}

  async save(): Promise<void> {
    const { seat, info: picked, yours, shown } = this.editor.selection;
    const source = yours !== null && shown !== null ? shown.model.getValue() : null;
    const info = source === null ? picked : await this.saveSource(shown!, source);
    if (source !== null && info === null) {
      return;
    }
    if (info !== null && !this.editor.fitsSeat(info)) {
      this.status.textContent = `${source === null ? "" : "Saved, but "}${info.name} doesn't fit this seat`;
      return;
    }
    this.apply(seat, info, source);
  }

  /** Shows the game window's answer to a save. */
  answer(message: Extract<EditorMessage, { type: "applied" | "apply-failed" }>): void {
    this.status.textContent =
      message.type === "apply-failed"
        ? `Saved, but the game window couldn't play it: ${message.message}`
        : message.restarted
          ? "Saved, and restarted the wave"
          : `Saved, and played back to ${message.time.toFixed(1)}`;
  }

  // makes the script the seat's pick and asks the game window to play it
  private apply(seat: Seat, info: ScriptInfo | null, source: string | null): void {
    const { picks, channel } = this.targets;
    let { wave } = this.editor.selection;
    if (info !== null && !info.waves.includes(wave)) {
      wave = info.waves[0]!;
      this.editor.setWave(wave);
    }
    const id = info?.id ?? IDLE;
    picks.save({ ...picks.load(), [seat]: id });
    this.editor.savedPick(seat);
    this.editor.refresh();
    channel.post({ type: "apply", seat, wave, id, source });
    this.status.textContent = "Saved";
  }

  // adds your script, or returns null after marking why it can't be
  private async saveSource(shown: ScriptModel, source: string): Promise<ScriptInfo | null> {
    const { library, models } = this.targets;
    const info = await this.add(shown.model, source);
    // a script that didn't load is replaced, and edits saved under another id leave the old script as it was
    if (info !== null && shown.id !== info.id) {
      if (shown.id === null) {
        library.remove(shown.yours!);
      }
      models.forget(shown);
    }
    return info;
  }

  // adds the source to your scripts, or marks why it can't be
  private async add(model: monaco.editor.ITextModel, source: string): Promise<ScriptInfo | null> {
    const { monaco, library } = this.targets;
    try {
      const info = await library.add(source);
      monaco.editor.setModelMarkers(model, SAVE, []);
      return info;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      monaco.editor.setModelMarkers(model, SAVE, [
        {
          severity: monaco.MarkerSeverity.Error,
          message,
          startLineNumber: 1,
          startColumn: 1,
          endLineNumber: 1,
          endColumn: 1,
        },
      ]);
      this.status.textContent = `Didn't save: ${message}`;
      return null;
    }
  }
}
