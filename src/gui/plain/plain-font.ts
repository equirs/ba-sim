import type { Point } from "../../render/camera";
import type { TextRun } from "../../render/text-run";
import { SHADOW, type GuiFont } from "../bitmap-font";

/** How a plain font draws: its CSS font and the client font's ascent, which sets its line spacing. */
export interface PlainFontStyle {
  readonly css: string;
  readonly ascent: number;
}

/** Draws text in a system font, measured and placed as the client's bitmap fonts are. */
export class PlainFont implements GuiFont {
  private readonly measure: OffscreenCanvasRenderingContext2D;
  private readonly widths = new Map<string, number>();
  private readonly extents: { maxAscent: number; maxDescent: number };

  constructor(private readonly style: PlainFontStyle) {
    this.measure = new OffscreenCanvas(1, 1).getContext("2d")!;
    this.measure.font = style.css;
    const metrics = this.measure.measureText("ÅHgjy|");
    this.extents = {
      maxAscent: Math.ceil(metrics.actualBoundingBoxAscent),
      maxDescent: Math.ceil(metrics.actualBoundingBoxDescent),
    };
  }

  get ascent(): number {
    return this.style.ascent;
  }

  get lineHeight(): number {
    return this.style.ascent;
  }

  middleBaseline(top: number, height: number, lines = 1): number {
    const { maxAscent, maxDescent } = this.extents;
    return top + maxAscent + Math.trunc((height - maxAscent - maxDescent - this.lineHeight * (lines - 1)) / 2);
  }

  topBaseline(top: number): number {
    return top + this.extents.maxAscent;
  }

  textExtent(text: string): { maxAscent: number; maxDescent: number } {
    const metrics = this.measure.measureText(text);
    return {
      maxAscent: Math.ceil(metrics.actualBoundingBoxAscent),
      maxDescent: Math.ceil(metrics.actualBoundingBoxDescent),
    };
  }

  inkWidth(text: string): number {
    return this.width(text);
  }

  width(text: string): number {
    let width = this.widths.get(text);
    if (width === undefined) {
      width = Math.round(this.measure.measureText(text).width);
      this.widths.set(text, width);
    }
    return width;
  }

  draw(ctx: CanvasRenderingContext2D, runs: readonly TextRun[], { x, y }: Point, shadow = true): void {
    ctx.save();
    ctx.font = this.style.css;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    if (shadow) {
      this.drawRuns(
        ctx,
        runs.map(({ text }) => ({ text, color: SHADOW })),
        x + 1,
        y + 1,
      );
    }
    this.drawRuns(ctx, runs, x, y);
    ctx.restore();
  }

  private drawRuns(ctx: CanvasRenderingContext2D, runs: readonly TextRun[], x: number, y: number): void {
    let pen = x;
    for (const { text, color } of runs) {
      ctx.fillStyle = color;
      ctx.fillText(text, pen, y);
      pen += this.width(text);
    }
  }
}
