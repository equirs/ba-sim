import { initialize } from "monaco-editor/internal/common/initialize";
import { typescript } from "monaco-editor/languages/features/typescript/lib/typescriptServices";
import { TypeScriptWorker } from "monaco-editor/languages/features/typescript/tsWorker";
import type { Tile } from "../../sim/tile";
import { statementTree, type StatementBlock } from "../progress/statement-tree";
import { tileAt } from "../tiles/tile-evaluator";

/** The methods this worker adds to Monaco's TypeScript worker, for files named by URI (e.g. "file:///scripts/a.ts"). */
export interface ScriptAnalysis {
  /** Returns the tile at the offset in the file, or null. */
  tileAt(fileName: string, offset: number): Promise<Tile | null>;
  /** Returns the file's statements, or null if the worker doesn't have the file. */
  statementTree(fileName: string): Promise<StatementBlock | null>;
}

class ScriptWorker extends TypeScriptWorker implements ScriptAnalysis {
  async tileAt(fileName: string, offset: number): Promise<Tile | null> {
    const program = this.getLanguageService().getProgram();
    return program === undefined ? null : tileAt(typescript, program, fileName, offset);
  }

  async statementTree(fileName: string): Promise<StatementBlock | null> {
    const file = this.getLanguageService().getProgram()?.getSourceFile(fileName);
    return file === undefined ? null : statementTree(typescript, file);
  }
}

// the same start-up as Monaco's ts.worker.js, which waits for a first message before the one with its settings
self.onmessage = () => initialize((context, createData) => new ScriptWorker(context, createData));
