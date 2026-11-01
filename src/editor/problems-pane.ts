import type * as monaco from "monaco-editor";
import { required } from "../ui/dom";
import type { Monaco } from "./monaco-setup";

/**
 * Lists the shown script's errors and warnings, collapsed until opened. It opens only while there are some, and
 * clicking one moves the cursor to it.
 */
export class ProblemsPane {
  private readonly summary: HTMLElement;
  private readonly list: HTMLElement;

  constructor(
    private readonly pane: HTMLDetailsElement,
    private readonly monaco: Monaco,
    private readonly editor: monaco.editor.IStandaloneCodeEditor,
  ) {
    this.summary = required(pane, "[data-editor=problems-summary]");
    this.list = required(pane, "[data-editor=problem-list]");
    this.summary.addEventListener("click", (event) => {
      if (this.list.childElementCount === 0) {
        event.preventDefault();
      }
    });
    monaco.editor.onDidChangeMarkers((uris) => {
      const shown = editor.getModel()?.uri.toString();
      if (uris.some((uri) => uri.toString() === shown)) {
        this.show();
      }
    });
    editor.onDidChangeModel(() => this.show());
    this.show();
  }

  private show(): void {
    const model = this.editor.getModel();
    const markers = model === null ? [] : this.monaco.editor.getModelMarkers({ resource: model.uri });
    const { Error, Warning } = this.monaco.MarkerSeverity;
    const problems = markers
      .filter((marker) => marker.severity === Error || marker.severity === Warning)
      .sort((a, b) => a.startLineNumber - b.startLineNumber || a.startColumn - b.startColumn);
    this.list.replaceChildren(...problems.map((marker) => this.item(marker)));
    this.summary.textContent = problems.length === 0 ? "No problems" : `Problems (${problems.length})`;
    this.pane.dataset.empty = String(problems.length === 0);
    if (problems.length === 0) {
      this.pane.open = false;
    }
  }

  private item(marker: monaco.editor.IMarker): HTMLElement {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "editor__problem";
    button.dataset.severity = marker.severity === this.monaco.MarkerSeverity.Error ? "error" : "warning";
    // messages quote the script's code, so they only ever go in as text
    button.textContent = `Line ${marker.startLineNumber}: ${marker.message}`;
    button.addEventListener("click", () => {
      const position = { lineNumber: marker.startLineNumber, column: marker.startColumn };
      this.editor.setPosition(position);
      this.editor.revealPositionInCenter(position);
      this.editor.focus();
    });
    item.append(button);
    return item;
  }
}
