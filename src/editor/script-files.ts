import type * as monaco from "monaco-editor";
import type { ScriptLibrary } from "../script-library/script-library";
import { SEAT_ROLES } from "../sim/player/scroll-order";
import { formatOf } from "../scripting/formats";
import type { ScriptEditor } from "./script-editor";
import type { ScriptModels } from "./script-models";
import { fieldRange, withField } from "./script-name";
import { scriptTemplate } from "./script-template";

/** Adds, renames and deletes your scripts from the editor. */
export class ScriptFiles {
  constructor(
    private readonly library: ScriptLibrary,
    private readonly models: ScriptModels,
    private readonly editor: ScriptEditor,
    private readonly status: HTMLElement,
  ) {}

  /** Adds a script for the selected seat's role, wave and format from a template, and shows it. */
  async add(): Promise<void> {
    const { library, editor } = this;
    const { seat, wave, order } = editor.selection;
    const taken = (id: string) => library.byId(id) !== undefined;
    const info = await library.add(scriptTemplate(SEAT_ROLES[seat], wave, formatOf(order).format, taken));
    editor.pickUnsaved(info.id);
  }

  /**
   * Renames the selected script if it is yours, in its saved source and in the editor, where unsaved edits stay
   * unsaved. Its id stays, so picks still find it.
   */
  async rename(): Promise<void> {
    const { yours, shown } = this.editor.selection;
    const name = askName(yours?.info?.name);
    if (yours === null || name === null) {
      return;
    }
    const source = withField(yours.source, "name", name);
    if (source === null || (await this.library.check(source)).name !== name) {
      this.status.textContent = "Couldn't find the script's name. Change its name: in the code, then save.";
      return;
    }
    await this.library.add(source);
    if (shown !== null) {
      renameIn(shown.model, name);
    }
    this.status.textContent = `Renamed to ${name}`;
  }

  /** Deletes the selected script if it is yours, once confirmed. */
  delete(): void {
    const { yours, shown } = this.editor.selection;
    if (yours === null || !confirm(`Delete ${yours.info?.name ?? "this script"}? This can't be undone.`)) {
      return;
    }
    if (shown !== null) {
      this.models.forget(shown);
    }
    this.library.remove(yours);
  }
}

// returns a new name typed for the script, or null for none or the same one
function askName(old: string | undefined): string | null {
  const name = old === undefined ? null : prompt("Rename the script", old)?.trim();
  return name === undefined || name === null || name === "" || name === old ? null : name;
}

// an undoable edit of the name in the editor, which leaves other edits as they are
function renameIn(model: monaco.editor.ITextModel, name: string): void {
  const range = fieldRange(model.getValue(), "name");
  if (range === null) {
    return;
  }
  const start = model.getPositionAt(range.start);
  const end = model.getPositionAt(range.end);
  const edit = {
    range: {
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column,
    },
    text: JSON.stringify(name),
  };
  model.pushEditOperations([], [edit], () => null);
}
