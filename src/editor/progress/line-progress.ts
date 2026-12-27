import type * as monaco from "monaco-editor";
import type { TraceReport } from "../../script-library/editor-channel";
import type { LineTrace } from "../../scripting/run/line-trace";
import type { EditorParts, Selection } from "../script-editor";
import { scriptAnalysis } from "../worker/script-analysis";
import { lineMarks } from "./line-marks";
import { lineDecoration, progressDecorations } from "./progress-decorations";
import type { StatementBlock } from "./statement-tree";
import { SCRIPT_SCOPE, scopedTrace } from "./trace-scope";

/** A model's lines as the game window ran them, kept in place as you edit. */
interface Anchored {
  readonly model: monaco.editor.ITextModel;
  readonly version: number;
  /** A decoration per line of the source that ran, which moves with edits. */
  readonly anchors: readonly string[];
  readonly tree: StatementBlock;
}

/**
 * Marks the lines of the shown seat's script that finished by the game window's tick in the gutter, with the wave time,
 * and highlights the lines it waits on.
 */
export class LineProgress {
  private traces: readonly TraceReport[] = [];
  private shownTick = 0;
  private anchored: Anchored | null = null;
  private shownTrace: LineTrace | null = null;
  private readonly marks: monaco.editor.IEditorDecorationsCollection;
  private readonly renderListeners: (() => void)[] = [];
  /** Counts refreshes, so a slow one can't replace a later one. */
  private requests = 0;

  constructor(
    private readonly parts: EditorParts,
    private readonly selection: () => Selection,
  ) {
    this.marks = parts.editor.createDecorationsCollection();
  }

  setTraces(traces: readonly TraceReport[]): void {
    this.traces = traces;
    void this.refresh();
  }

  setTick(tick: number): void {
    this.shownTick = tick;
    this.render();
  }

  get tick(): number {
    return this.shownTick;
  }

  /** The shown script's trace, while the editor shows the source that ran or edits of it. */
  get trace(): LineTrace | null {
    return this.shownTrace;
  }

  /** The statements of the source that ran, while there is a trace. */
  get tree(): StatementBlock | null {
    return this.shownTrace === null ? null : (this.anchored?.tree ?? null);
  }

  /** Returns the line of the source that ran which is now at the line, if it still exists. */
  ranLine(line: number): number | null {
    const { anchored } = this;
    if (anchored === null || this.shownTrace === null) {
      return null;
    }
    const index = anchored.anchors.findIndex((id) => anchored.model.getDecorationRange(id)?.startLineNumber === line);
    return index < 0 ? null : index + 1;
  }

  /** Calls the listener after the marks change, e.g. on a new tick or trace. */
  onRender(listener: () => void): void {
    this.renderListeners.push(listener);
  }

  /** Finds the trace of the shown script on the selected seat, e.g. after another one was shown. */
  async refresh(): Promise<void> {
    const request = ++this.requests;
    const { seat, shown } = this.selection();
    const report = this.traces.find((trace) => trace.seat === seat && trace.scriptId === shown?.id);
    // a model with unsaved edits keeps the lines anchored when it last matched the source that ran
    if (report !== undefined && shown !== null && !this.parts.models.isUnsaved(shown)) {
      const tree = this.isAnchored(shown.model) ? this.anchored!.tree : await this.treeOf(shown.model);
      if (request !== this.requests) {
        return;
      }
      if (tree !== null) {
        this.anchor(shown.model, tree);
      }
    }
    this.shownTrace = report !== undefined && this.anchored?.model === shown?.model ? report.trace : null;
    this.render();
  }

  private render(): void {
    const { anchored, shownTrace: trace } = this;
    if (anchored === null || trace === null || this.parts.editor.getModel() !== anchored.model) {
      this.marks.clear();
    } else {
      const marks = lineMarks(scopedTrace(trace, SCRIPT_SCOPE, this.tick), this.tick, anchored.tree);
      const now = (line: number) =>
        anchored.model.getDecorationRange(anchored.anchors[line - 1] ?? "")?.startLineNumber;
      this.marks.set(progressDecorations(marks, now));
    }
    this.renderListeners.forEach((listener) => listener());
  }

  private isAnchored(model: monaco.editor.ITextModel): boolean {
    return this.anchored?.model === model && this.anchored.version === model.getVersionId();
  }

  private async treeOf(model: monaco.editor.ITextModel): Promise<StatementBlock | null> {
    try {
      return await (await scriptAnalysis(this.parts.monaco, model)).statementTree(model.uri.toString());
    } catch {
      // e.g. the model was disposed when another script was shown
      return null;
    }
  }

  private anchor(model: monaco.editor.ITextModel, tree: StatementBlock): void {
    if (this.isAnchored(model)) {
      return;
    }
    const old = this.anchored;
    if (old !== null && !old.model.isDisposed()) {
      old.model.deltaDecorations([...old.anchors], []);
    }
    const stickiness = this.parts.monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges;
    const lines = Array.from({ length: model.getLineCount() }, (_, i) => lineDecoration(i + 1, { stickiness }));
    this.anchored = { model, version: model.getVersionId(), anchors: model.deltaDecorations([], lines), tree };
  }
}
