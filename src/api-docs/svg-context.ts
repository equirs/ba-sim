import type { ArenaContext } from "../render/map-painter";

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  height: number;
}

/**
 * Collects canvas drawing as SVG paths. It joins the fills of a color between strokes and strokes of the same style, so
 * a color's fills can't rely on covering another's.
 */
export class SvgContext implements ArenaContext {
  fillStyle: ArenaContext["fillStyle"] = "";
  strokeStyle: ArenaContext["strokeStyle"] = "";
  lineWidth = 1;
  private readonly paths: string[] = [];
  private readonly fills = new Map<ArenaContext["fillStyle"], Rect[]>();
  private lines = "";
  private strokes: { readonly style: string; lines: string } | null = null;

  fillRect(x: number, y: number, width: number, height: number): void {
    this.endStrokes();
    const rects = this.fills.get(this.fillStyle) ?? [];
    this.fills.set(this.fillStyle, rects);
    const last = rects.at(-1);
    // the painter goes up each column, so runs of a color become one rectangle
    if (last !== undefined && last.x === x && last.width === width && y + height === last.y) {
      rects[rects.length - 1] = { x, y, width, height: height + last.height };
    } else {
      rects.push({ x, y, width, height });
    }
  }

  strokeRect(x: number, y: number, width: number, height: number): void {
    this.addStroke(rectPath({ x, y, width, height }));
  }

  beginPath(): void {
    this.lines = "";
  }

  moveTo(x: number, y: number): void {
    this.lines += `M${x} ${y}`;
  }

  lineTo(x: number, y: number): void {
    this.lines += `L${x} ${y}`;
  }

  stroke(): void {
    this.addStroke(this.lines);
  }

  /** Returns the drawing so far as path elements. */
  toString(): string {
    this.endFills();
    this.endStrokes();
    return this.paths.join("\n");
  }

  private addStroke(lines: string): void {
    this.endFills();
    const style = `stroke="${String(this.strokeStyle)}" stroke-width="${this.lineWidth}"`;
    if (this.strokes?.style !== style) {
      this.endStrokes();
      this.strokes = { style, lines: "" };
    }
    this.strokes!.lines += lines;
  }

  private endFills(): void {
    for (const [color, rects] of this.fills) {
      this.paths.push(`<path fill="${String(color)}" d="${rects.map(rectPath).join("")}"/>`);
    }
    this.fills.clear();
  }

  private endStrokes(): void {
    if (this.strokes !== null) {
      this.paths.push(`<path fill="none" ${this.strokes.style} d="${this.strokes.lines}"/>`);
      this.strokes = null;
    }
  }
}

function rectPath({ x, y, width, height }: Rect): string {
  return `M${x} ${y}h${width}v${height}h${-width}z`;
}
