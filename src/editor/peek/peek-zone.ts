import type * as monaco from "monaco-editor";
import { createPeekEditor, type Monaco } from "../monaco-setup";

// the most lines a peek shows before it scrolls
const MAX_LINES = 20;
// the header's, the grip's and the borders' heights, which editor.css sets too
const HEADER_HEIGHT = 24;
const GRIP_HEIGHT = 5;
const BORDERS_HEIGHT = 2;
// the fewest lines a drag leaves the peek
const MIN_LINES = 3;
const HEIGHT_KEY = "ba-sim.peek-height";

/** Keeps the height a peek was dragged to, which later peeks open at most. */
export interface PeekHeights {
  load(): number | null;
  save(height: number): void;
}

/** Returns the peek heights kept in the storage, or kept for no one without it. */
export function storedPeekHeights(storage: Storage | null): PeekHeights {
  return {
    load: () => {
      const height = Number(storage?.getItem(HEIGHT_KEY));
      return height > 0 ? height : null;
    },
    save: (height) => storage?.setItem(HEIGHT_KEY, String(Math.round(height))),
  };
}

let peeks = 0;

/**
 * A box under a line of the host editor, with a header and a read-only editor, like Monaco's own peek. A view zone makes
 * room for it, and an overlay widget follows the zone, since a zone's own node can't take clicks. The grip under it
 * resizes it.
 */
export class PeekZone {
  readonly header: HTMLElement;
  readonly editor: monaco.editor.IStandaloneCodeEditor;
  private readonly node = document.createElement("div");
  private readonly body = document.createElement("div");
  private readonly grip = document.createElement("div");
  private bodyHeight = 0;
  private readonly widget: monaco.editor.IOverlayWidget;
  private readonly zone: monaco.editor.IViewZone;
  private zoneId = "";
  private height = 0;
  /** Tracks the line the peek opened under, which edits above it move. */
  private readonly anchor: monaco.editor.IEditorDecorationsCollection;
  private readonly layoutListener: monaco.IDisposable;

  constructor(
    private readonly monaco: Monaco,
    private readonly host: monaco.editor.ICodeEditor,
    line: number,
    private readonly heights: PeekHeights,
  ) {
    this.node.className = "helper-peek";
    this.header = this.node.appendChild(document.createElement("div"));
    this.header.className = "helper-peek__header";
    this.body.className = "helper-peek__body";
    this.grip.className = "helper-peek__grip";
    this.grip.title = "Drag to resize";
    this.node.append(this.body, this.grip);
    this.bindGrip();
    const id = `helper-peek-${++peeks}`;
    this.widget = { getId: () => id, getDomNode: () => this.node, getPosition: () => null };
    host.addOverlayWidget(this.widget);
    this.editor = createPeekEditor(this.body);
    this.anchor = host.createDecorationsCollection([
      {
        range: new monaco.Range(line, 1, line, 1),
        options: { stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges },
      },
    ]);
    this.zone = {
      afterLineNumber: line,
      heightInPx: 0,
      domNode: document.createElement("div"),
      suppressMouseDown: true,
      onDomNodeTop: (top) => {
        this.node.style.top = `${top}px`;
      },
    };
    host.changeViewZones((accessor) => {
      this.zoneId = accessor.addZone(this.zone);
    });
    this.layoutListener = host.onDidLayoutChange(() => this.layoutWidth());
    this.layoutWidth();
  }

  /** The line of the host the peek is under. */
  get line(): number {
    return this.anchor.getRange(0)?.startLineNumber ?? this.zone.afterLineNumber;
  }

  /** Sizes the peek for that many of the editor's lines, up to the height last dragged to, past which it scrolls. */
  showLines(count: number): void {
    const most = this.heights.load() ?? MAX_LINES * this.lineHeight;
    this.resize(Math.min(count * this.lineHeight, most));
    this.reveal();
  }

  dispose(): void {
    this.layoutListener.dispose();
    this.anchor.clear();
    this.host.changeViewZones((accessor) => accessor.removeZone(this.zoneId));
    this.host.removeOverlayWidget(this.widget);
    this.editor.dispose();
  }

  private get lineHeight(): number {
    return this.editor.getOption(this.monaco.editor.EditorOption.lineHeight);
  }

  private resize(bodyHeight: number): void {
    this.bodyHeight = bodyHeight;
    this.body.style.height = `${bodyHeight}px`;
    this.editor.layout();
    this.zone.afterLineNumber = this.line;
    this.height = HEADER_HEIGHT + bodyHeight + GRIP_HEIGHT + BORDERS_HEIGHT;
    this.zone.heightInPx = this.height;
    this.host.changeViewZones((accessor) => accessor.layoutZone(this.zoneId));
  }

  // resizes the peek as the grip is dragged, from a few lines up to the host's height, and keeps the height
  private bindGrip(): void {
    this.grip.addEventListener("pointerdown", (down) => {
      down.preventDefault();
      this.grip.setPointerCapture(down.pointerId);
      const start = this.bodyHeight;
      const most = this.host.getLayoutInfo().height - HEADER_HEIGHT - GRIP_HEIGHT - BORDERS_HEIGHT;
      const move = (event: PointerEvent) => {
        const height = start + event.clientY - down.clientY;
        this.resize(Math.max(MIN_LINES * this.lineHeight, Math.min(height, most)));
        this.reveal();
      };
      const end = () => {
        this.grip.removeEventListener("pointermove", move);
        this.heights.save(this.bodyHeight);
      };
      this.grip.addEventListener("pointermove", move);
      this.grip.addEventListener("lostpointercapture", end, { once: true });
    });
  }

  // scrolls the host down until the peek's bottom is in view, keeping its line in view
  private reveal(): void {
    const { host } = this;
    const lineTop = host.getTopForLineNumber(this.line);
    const bottom = lineTop + host.getOption(this.monaco.editor.EditorOption.lineHeight) + this.height;
    const { height } = host.getLayoutInfo();
    if (bottom > host.getScrollTop() + height) {
      host.setScrollTop(Math.min(bottom - height, lineTop));
    }
  }

  private layoutWidth(): void {
    const { width, verticalScrollbarWidth } = this.host.getLayoutInfo();
    this.node.style.width = `${width - verticalScrollbarWidth}px`;
  }
}
