import type * as monaco from "monaco-editor";
import type { ScriptLibrary } from "../scripts/script-library";
import { fittingScripts } from "../scripts/team-picks";
import { seatLabel, seatsOf, type Seat } from "../sim/scroll-order";
import { option, required } from "../ui/dom";
import { IDLE, scriptOptions } from "../ui/script-options";
import type { Monaco } from "./monaco-setup";
import type { SavedTeam } from "./saved-team";
import type { ScriptModels } from "./script-models";

/** Monaco, its editor, and the scripts' models. */
export interface EditorParts {
  readonly monaco: Monaco;
  readonly editor: monaco.editor.IStandaloneCodeEditor;
  readonly models: ScriptModels;
}

/** The editor page's seat and script pickers, and the picked script in the editor. */
export class ScriptEditor {
  private readonly seat: HTMLSelectElement;
  private readonly script: HTMLSelectElement;
  private readonly status: HTMLElement;
  private readonly code: HTMLElement;
  private readonly empty: HTMLElement;
  /** Counts the scripts shown, so a slow load can't replace a later pick. */
  private shown = 0;

  constructor(
    root: HTMLElement,
    private readonly parts: EditorParts,
    private readonly library: ScriptLibrary,
    private readonly team: SavedTeam,
  ) {
    this.seat = required<HTMLSelectElement>(root, "[data-editor=seat]");
    this.script = required<HTMLSelectElement>(root, "[data-editor=script]");
    this.status = required(root, "[data-editor=status]");
    this.code = required(root, "[data-editor=code]");
    this.empty = required(root, "[data-editor=empty]");
    const { order, slot } = team;
    this.seat.append(...seatsOf(order).map((seat, i) => option(String(i + 1), seatLabel(order, seat))));
    this.seat.value = String(slot);
    this.seat.addEventListener("change", () => this.showSeat());
    this.script.addEventListener("change", () => void this.showScript());
    this.showSeat();
  }

  private get selectedSeat(): Seat {
    return seatsOf(this.team.order)[Number(this.seat.value) - 1]!;
  }

  // lists the scripts that fit the seat, with its pick selected
  private showSeat(): void {
    const seat = this.selectedSeat;
    const fitting = fittingScripts(this.library.all(), seat, this.team.wave);
    this.script.replaceChildren(...scriptOptions(this.library, fitting));
    this.script.value = fitting.find((info) => info.id === this.team.picks[seat])?.id ?? IDLE;
    void this.showScript();
  }

  private async showScript(): Promise<void> {
    const { monaco, editor, models } = this.parts;
    const info = this.library.byId(this.script.value);
    const request = ++this.shown;
    this.code.hidden = info === undefined;
    this.empty.hidden = info !== undefined;
    this.status.textContent = "";
    if (info === undefined) {
      editor.setModel(null);
      return;
    }
    const { model, builtInFile, line } = await models.get(info);
    if (request !== this.shown) {
      return;
    }
    const readOnly = builtInFile !== null;
    // built-in scripts import the sim's own modules, which the editor doesn't have
    monaco.typescript.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: readOnly });
    editor.updateOptions({ readOnly });
    editor.setModel(model);
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.revealLineNearTop(line);
    this.status.textContent = readOnly ? `Read-only: src/strategies/${builtInFile}` : "";
  }
}
