import { initialize } from "monaco-editor/internal/common/initialize";
import { typescript } from "monaco-editor/languages/features/typescript/lib/typescriptServices";
import { TypeScriptWorker } from "monaco-editor/languages/features/typescript/tsWorker";
import type { Tile } from "../../sim/tile";
import { tileAt } from "./tile-evaluator";

/** The methods this worker adds to Monaco's TypeScript worker. */
export interface TileFinder {
  /** Returns the tile at the offset in the file (e.g. "file:///scripts/a.ts"), or null. */
  tileAt(fileName: string, offset: number): Promise<Tile | null>;
}

class TileWorker extends TypeScriptWorker implements TileFinder {
  async tileAt(fileName: string, offset: number): Promise<Tile | null> {
    const program = this.getLanguageService().getProgram();
    return program === undefined ? null : tileAt(typescript, program, fileName, offset);
  }
}

// the same start-up as Monaco's ts.worker.js, which waits for a first message before the one with its settings
self.onmessage = () => initialize((context, createData) => new TileWorker(context, createData));
