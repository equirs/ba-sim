import type * as monaco from "monaco-editor";
import type { EditorChannel } from "../scripts/editor-channel";
import type { Tile } from "../sim/tile";
import { tileAt } from "./tile-source";

/** Outlines a `tile(x, y)` under the editor's pointer in the game window. */
export class TilePointer {
  private pointedAt: Tile | null = null;

  constructor(
    editor: monaco.editor.IStandaloneCodeEditor,
    private readonly channel: EditorChannel,
  ) {
    editor.onMouseMove((event) => {
      const at = event.target.position;
      const line = at === null ? undefined : editor.getModel()?.getLineContent(at.lineNumber);
      this.pointAt(at === null || line === undefined ? null : tileAt(line, at.column - 1));
    });
    editor.onMouseLeave(() => this.pointAt(null));
    window.addEventListener("pagehide", () => this.pointAt(null));
  }

  // sends only changes
  private pointAt(tile: Tile | null): void {
    if (tile?.x !== this.pointedAt?.x || tile?.y !== this.pointedAt?.y) {
      this.pointedAt = tile;
      this.channel.post({ type: "point-at-tile", tile });
    }
  }
}
