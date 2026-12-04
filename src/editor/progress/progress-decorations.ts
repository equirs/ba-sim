import type * as monaco from "monaco-editor";
import { waveSeconds } from "../../sim/wave/schedule";
import type { LineMarks } from "./line-marks";

const styledTicks = new Set<number>();
let styles: HTMLStyleElement | null = null;

/**
 * Returns the gutter marks of the finished lines, with the wave time, and of the lines the script waits on. `at`
 * returns where a line of the source that ran is now, if it still exists.
 */
export function progressDecorations(
  { finished, waiting }: LineMarks,
  at: (line: number) => number | undefined = (line) => line,
): monaco.editor.IModelDeltaDecoration[] {
  const decorations: monaco.editor.IModelDeltaDecoration[] = [];
  for (const [line, tick] of finished) {
    const now = at(line);
    if (now !== undefined && !waiting.includes(line)) {
      decorations.push(lineDecoration(now, { linesDecorationsClassName: `line-done ${tickClass(tick)}` }));
    }
  }
  for (const line of waiting) {
    const now = at(line);
    if (now !== undefined) {
      decorations.push(
        lineDecoration(now, { className: "line-waiting", linesDecorationsClassName: "line-waiting-gutter" }),
      );
    }
  }
  return decorations;
}

export function lineDecoration(
  line: number,
  options: monaco.editor.IModelDecorationOptions,
): monaco.editor.IModelDeltaDecoration {
  return {
    range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
    options: { isWholeLine: true, ...options },
  };
}

// a class per tick, whose gutter text is that tick's wave time
function tickClass(tick: number): string {
  const name = `line-done-${tick}`;
  if (!styledTicks.has(tick)) {
    styledTicks.add(tick);
    styles ??= document.head.appendChild(document.createElement("style"));
    styles.append(`.${name}::before { content: "✓ ${waveSeconds(tick).toFixed(1)}"; }\n`);
  }
  return name;
}
