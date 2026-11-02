import type * as monaco from "monaco-editor";
import type { TraceReport } from "../../scripts/editor-channel";
import type { LineTrace } from "../../sim/scripting/line-trace";
import { waveSeconds } from "../../sim/schedule";
import type { EditorParts, Selection } from "../script-editor";
import { scriptAnalysis } from "../worker/script-analysis";
import { lineMarks } from "./line-marks";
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
  private tick = 0;
  private anchored: Anchored | null = null;
  private trace: LineTrace | null = null;
  private readonly marks: monaco.editor.IEditorDecorationsCollection;
  private readonly styles = document.head.appendChild(document.createElement("style"));
  private readonly styledTicks = new Set<number>();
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
    this.tick = tick;
    this.render();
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
    this.trace = report !== undefined && this.anchored?.model === shown?.model ? report.trace : null;
    this.render();
  }

  private render(): void {
    const { anchored, trace } = this;
    if (anchored === null || trace === null || this.parts.editor.getModel() !== anchored.model) {
      this.marks.clear();
      return;
    }
    const { finished, waiting } = lineMarks(scopedTrace(trace, SCRIPT_SCOPE, this.tick), this.tick, anchored.tree);
    const now = (line: number) => anchored.model.getDecorationRange(anchored.anchors[line - 1] ?? "")?.startLineNumber;
    const decorations: monaco.editor.IModelDeltaDecoration[] = [];
    for (const [line, tick] of finished) {
      const at = now(line);
      if (at !== undefined && !waiting.includes(line)) {
        decorations.push(lineDecoration(at, { linesDecorationsClassName: `line-done ${this.tickClass(tick)}` }));
      }
    }
    for (const line of waiting) {
      const at = now(line);
      if (at !== undefined) {
        decorations.push(
          lineDecoration(at, { className: "line-waiting", linesDecorationsClassName: "line-waiting-gutter" }),
        );
      }
    }
    this.marks.set(decorations);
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

  // a class per tick, whose gutter text is that tick's wave time
  private tickClass(tick: number): string {
    const name = `line-done-${tick}`;
    if (!this.styledTicks.has(tick)) {
      this.styledTicks.add(tick);
      this.styles.append(`.${name}::before { content: "✓ ${waveSeconds(tick).toFixed(1)}"; }\n`);
    }
    return name;
  }
}

function lineDecoration(
  line: number,
  options: monaco.editor.IModelDecorationOptions,
): monaco.editor.IModelDeltaDecoration {
  return {
    range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
    options: { isWholeLine: true, ...options },
  };
}
