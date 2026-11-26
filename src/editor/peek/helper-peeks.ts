import type * as monaco from "monaco-editor";
import { moduleFileOf } from "../monaco-setup";
import { lineMarks } from "../progress/line-marks";
import type { LineProgress } from "../progress/line-progress";
import { progressDecorations } from "../progress/progress-decorations";
import { statementAt, type StatementBlock } from "../progress/statement-tree";
import { calledScope, scopedTrace, SCRIPT_SCOPE, type Lines, type TraceScope } from "../progress/trace-scope";
import type { EditorParts } from "../script-editor";
import { scriptAnalysis } from "../worker/script-analysis";
import { PeekZone, type PeekHeights } from "./peek-zone";

/** A "ba-sim" definition shown in the peek. */
interface PeekView {
  readonly name: string;
  readonly model: monaco.editor.ITextModel;
  /** The definition's top-level statement. */
  readonly lines: Lines;
  /** The line gone to. */
  readonly line: number;
  readonly tree: StatementBlock | null;
  /** The call the peek shows the progress of, or null if the trace never waited in one. */
  readonly scope: TraceScope | null;
}

const OPEN_KEY = "helperPeekOpen";

/**
 * Opens a peek under the script's line when going to a "ba-sim" definition from it (e.g. Ctrl+click), with line
 * progress for that call of a helper. Going to another file's definition from the peek follows the call into it, and
 * the header leads back.
 */
export class HelperPeeks {
  private peek: PeekZone | null = null;
  private marks: monaco.editor.IEditorDecorationsCollection | null = null;
  private path: PeekView[] = [];
  private readonly open: monaco.editor.IContextKey<boolean>;
  /** Counts the definitions gone to, so a slow one can't replace a later one. */
  private requests = 0;

  constructor(
    private readonly parts: EditorParts,
    private readonly progress: LineProgress,
    private readonly heights: PeekHeights,
  ) {
    const { monaco, editor } = parts;
    monaco.editor.registerEditorOpener({ openCodeEditor: (source, resource, at) => this.goTo(source, resource, at) });
    this.open = editor.createContextKey(OPEN_KEY, false);
    editor.addCommand(monaco.KeyCode.Escape, () => this.close(), `${OPEN_KEY} && !suggestWidgetVisible`);
    editor.onDidChangeModel(() => this.close());
    progress.onRender(() => this.render());
  }

  /** Closes the peek, and drops a definition still loading. */
  close(): void {
    this.requests++;
    this.remove();
  }

  private remove(): void {
    this.peek?.dispose();
    this.peek = null;
    this.marks = null;
    this.path = [];
    this.open.set(false);
  }

  // handles "ba-sim" definitions gone to from the script or the peek, except ones in the peek's file, which Monaco
  // scrolls to in the peek
  private goTo(
    source: monaco.editor.ICodeEditor,
    resource: monaco.Uri,
    at?: monaco.IRange | monaco.IPosition,
  ): boolean {
    const model = this.parts.monaco.editor.getModel(resource);
    const fromPeek = this.peek !== null && source === this.peek.editor;
    if (moduleFileOf(resource) === null || model === null || (source !== this.parts.editor && !fromPeek)) {
      return false;
    }
    if (fromPeek && model === source.getModel()) {
      return false;
    }
    const position = at === undefined ? { lineNumber: 1, column: 1 } : startOf(at);
    void this.show(source.getPosition()?.lineNumber ?? 1, model, position, fromPeek);
    return true;
  }

  private async show(
    from: number,
    model: monaco.editor.ITextModel,
    at: monaco.IPosition,
    fromPeek: boolean,
  ): Promise<void> {
    const request = ++this.requests;
    const tree = await treeOf(this.parts, model);
    if (request !== this.requests) {
      return;
    }
    // the definition's top-level statement, since the module's files define helpers at the top level
    const definition = tree?.statements.find((node) => node.start <= at.lineNumber && at.lineNumber <= node.end);
    const view = {
      name: model.getWordAtPosition(at)?.word ?? moduleFileOf(model.uri)!,
      model,
      lines: definition ?? { start: at.lineNumber, end: at.lineNumber },
      line: at.lineNumber,
      tree,
      scope: this.scopeOf(from, model, fromPeek),
    };
    if (fromPeek) {
      this.path.push(view);
    } else {
      this.remove();
      this.peek = new PeekZone(this.parts.monaco, this.parts.editor, from, this.heights);
      this.peek.editor.addCommand(this.parts.monaco.KeyCode.Escape, () => this.close());
      this.marks = this.peek.editor.createDecorationsCollection();
      this.path = [view];
      this.open.set(true);
    }
    this.showView();
  }

  // returns the scope of the call on the line, in the script or in the peek's file
  private scopeOf(line: number, model: monaco.editor.ITextModel, fromPeek: boolean): TraceScope | null {
    const { trace } = this.progress;
    const file = moduleFileOf(model.uri)!;
    if (trace === null) {
      return null;
    }
    if (fromPeek) {
      const { scope, tree } = this.path.at(-1)!;
      return scope === null ? null : calledScope(trace, scope, statementLines(tree, line), file);
    }
    const ran = this.progress.ranLine(line);
    return ran === null ? null : calledScope(trace, SCRIPT_SCOPE, statementLines(this.progress.tree, ran), file);
  }

  // shows the last view of the path
  private showView(): void {
    const { peek } = this;
    const view = this.path.at(-1);
    if (peek === null || view === undefined) {
      return;
    }
    peek.editor.setModel(view.model);
    peek.showLines(view.lines.end - view.lines.start + 1);
    peek.editor.setScrollTop(peek.editor.getTopForLineNumber(view.lines.start));
    // e.g. a member deep in an interface
    peek.editor.revealLineInCenterIfOutsideViewport(view.line);
    this.showHeader(peek, view);
    this.render();
  }

  private showHeader(peek: PeekZone, view: PeekView): void {
    const crumbs = this.path.map((step, i) => {
      if (step === view) {
        return text("span", "helper-peek__name", step.name);
      }
      const back = text("button", "helper-peek__crumb", step.name);
      back.title = moduleFileOf(step.model.uri) ?? "";
      back.addEventListener("click", () => {
        this.path = this.path.slice(0, i + 1);
        this.showView();
      });
      return back;
    });
    const parts = crumbs.flatMap((crumb, i) =>
      i === 0 ? [crumb] : [text("span", "helper-peek__separator", "›"), crumb],
    );
    const file = text("span", "helper-peek__file", moduleFileOf(view.model.uri) ?? "");
    const close = text("button", "helper-peek__close", "✕");
    close.title = "Close (Escape)";
    close.addEventListener("click", () => this.close());
    peek.header.replaceChildren(...parts, file, close);
  }

  private render(): void {
    const view = this.path.at(-1);
    const { trace, tick } = this.progress;
    if (this.marks === null || view === undefined) {
      return;
    }
    if (trace === null || view.scope === null || view.tree === null) {
      this.marks.clear();
      return;
    }
    this.marks.set(progressDecorations(lineMarks(scopedTrace(trace, view.scope, tick), tick, view.tree)));
  }
}

function startOf(at: monaco.IRange | monaco.IPosition): monaco.IPosition {
  return "startLineNumber" in at ? { lineNumber: at.startLineNumber, column: at.startColumn } : at;
}

// returns the lines of the innermost statement holding the line, e.g. a call that spans several
function statementLines(tree: StatementBlock | null, line: number): Lines {
  return (tree === null ? null : statementAt(tree, line)) ?? { start: line, end: line };
}

async function treeOf({ monaco }: EditorParts, model: monaco.editor.ITextModel): Promise<StatementBlock | null> {
  try {
    return await (await scriptAnalysis(monaco, model)).statementTree(model.uri.toString());
  } catch {
    return null;
  }
}

function text<K extends "span" | "button">(tag: K, className: string, content: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = content;
  if (element instanceof HTMLButtonElement) {
    element.type = "button";
  }
  return element;
}
