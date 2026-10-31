import type { Point } from "../render/camera";

/**
 * A font the GUI export wrote. Each glyph is its x in the atlas, its width and height, its offset from the pen and the
 * top of the line, and its advance.
 */
export interface FontExport {
  readonly ascent: number;
  readonly glyphs: Readonly<Record<string, readonly [number, number, number, number, number, number]>>;
}

/** Text in one color, as the client's color tags split a line. */
export interface TextRun {
  readonly text: string;
  readonly color: string;
}

const SHADOW = "#000000";

/** Draws text in one of the client's bitmap fonts, glyph by glyph, tinting the white glyph masks. */
export class BitmapFont {
  // the atlas tinted in each color drawn so far
  private readonly tinted = new Map<string, HTMLCanvasElement>();

  constructor(
    private readonly atlas: ImageBitmap,
    private readonly metrics: FontExport,
  ) {}

  get ascent(): number {
    return this.metrics.ascent;
  }

  width(text: string): number {
    let width = 0;
    for (const char of text) {
      width += this.metrics.glyphs[char.charCodeAt(0)]?.[5] ?? 0;
    }
    return width;
  }

  /** Draws the runs from a pen on the baseline, with the client's shadow a pixel down and to the right unless told not to. */
  draw(ctx: CanvasRenderingContext2D, runs: readonly TextRun[], { x, y }: Point, shadow = true): void {
    if (shadow) {
      this.drawRuns(
        ctx,
        runs.map(({ text }) => ({ text, color: SHADOW })),
        x + 1,
        y + 1,
      );
    }
    this.drawRuns(ctx, runs, x, y);
  }

  private drawRuns(ctx: CanvasRenderingContext2D, runs: readonly TextRun[], x: number, y: number): void {
    let pen = x;
    for (const { text, color } of runs) {
      const atlas = this.tint(color);
      for (const char of text) {
        const glyph = this.metrics.glyphs[char.charCodeAt(0)];
        if (glyph === undefined) {
          continue;
        }
        const [atlasX, width, height, offsetX, offsetY, advance] = glyph;
        ctx.drawImage(atlas, atlasX, 0, width, height, pen + offsetX, y - this.ascent + offsetY, width, height);
        pen += advance;
      }
    }
  }

  private tint(color: string): HTMLCanvasElement {
    let tinted = this.tinted.get(color);
    if (tinted === undefined) {
      tinted = document.createElement("canvas");
      tinted.width = this.atlas.width;
      tinted.height = this.atlas.height;
      const ctx = tinted.getContext("2d")!;
      ctx.drawImage(this.atlas, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, tinted.width, tinted.height);
      this.tinted.set(color, tinted);
    }
    return tinted;
  }
}
