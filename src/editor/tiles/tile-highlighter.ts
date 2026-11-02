import type * as monaco from "monaco-editor";
import type { EditorChannel } from "../../scripts/editor-channel";
import type { Tile } from "../../sim/tile";
import type { Monaco } from "../monaco-setup";
import type { TileFinder } from "./tile-worker";

type FindTile = (model: monaco.editor.ITextModel, offset: number) => Promise<Tile | null>;

/** Outlines the tiles of the expressions under the editor's pointer and cursor in the game window. */
export class TileHighlighter {
  private readonly pointer: TileLookup;
  private readonly cursor: TileLookup;
  // the sent tiles as "x,y" pairs
  private sent = "";

  constructor(
    private readonly monaco: Monaco,
    editor: monaco.editor.IStandaloneCodeEditor,
    private readonly channel: EditorChannel,
  ) {
    const find: FindTile = (model, offset) => this.tileAt(model, offset);
    this.pointer = new TileLookup(find, () => this.send());
    this.cursor = new TileLookup(find, () => this.send());
    const lookAtCursor = () => this.cursor.look(editor.getModel(), editor.getPosition());
    editor.onMouseMove((event) => this.pointer.look(editor.getModel(), event.target.position));
    editor.onMouseLeave(() => this.pointer.look(null, null));
    editor.onDidChangeCursorPosition(lookAtCursor);
    // an edit can change the tile under a cursor that stays put (e.g. Delete)
    editor.onDidChangeModelContent(lookAtCursor);
    editor.onDidChangeModel(lookAtCursor);
    window.addEventListener("pagehide", () => {
      this.pointer.look(null, null);
      this.cursor.look(null, null);
    });
  }

  private async tileAt(model: monaco.editor.ITextModel, offset: number): Promise<Tile | null> {
    try {
      const workerFor = await this.monaco.typescript.getTypeScriptWorker();
      // the worker is a TileWorker, and Monaco's proxy forwards any method to it
      const worker = (await workerFor(model.uri)) as unknown as TileFinder;
      return await worker.tileAt(model.uri.toString(), offset);
    } catch {
      // e.g. the model was disposed when another script was shown
      return null;
    }
  }

  // sends only changes
  private send(): void {
    const tiles = new Map<string, Tile>();
    for (const tile of [this.pointer.tile, this.cursor.tile]) {
      if (tile !== null) {
        tiles.set(`${tile.x},${tile.y}`, tile);
      }
    }
    const sent = [...tiles.keys()].join(" ");
    if (sent !== this.sent) {
      this.sent = sent;
      this.channel.post({ type: "point-at-tiles", tiles: [...tiles.values()] });
    }
  }
}

/** The tile at one position in the editor (e.g. the cursor's), kept up to date as the position moves. */
class TileLookup {
  tile: Tile | null = null;
  private key = "";

  constructor(
    private readonly find: FindTile,
    private readonly onChange: () => void,
  ) {}

  look(model: monaco.editor.ITextModel | null, position: monaco.IPosition | null): void {
    void this.update(model, position);
  }

  // only the latest lookup counts, since worker replies can come back out of order
  private async update(model: monaco.editor.ITextModel | null, position: monaco.IPosition | null): Promise<void> {
    const offset = model === null || position === null ? null : model.getOffsetAt(position);
    const key = model === null ? "" : `${model.uri.toString()} ${model.getVersionId()} ${offset}`;
    if (key === this.key) {
      return;
    }
    this.key = key;
    const tile = model === null || offset === null ? null : await this.find(model, offset);
    if (key === this.key) {
      this.tile = tile;
      this.onChange();
    }
  }
}
