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
  /** "#rrggbb" */
  readonly color: string;
}

const SHADOW = "#000000";

/** Draws text in one of the client's bitmap fonts, glyph by glyph, tinting the white glyph masks. */
export class BitmapFont {
  // the atlas tinted in each color drawn so far, or null while it's made
  private readonly tinted = new Map<string, ImageBitmap | null>();
  private mask: ImageData | null = null;

  constructor(
    private readonly atlas: ImageBitmap,
    private readonly metrics: FontExport,
  ) {}

  get ascent(): number {
    return this.metrics.ascent;
  }

  /**
   * Returns the first line's baseline with the lines centered in a box, as the client places widget text with vertical
   * alignment 1. It centers the span from the tallest glyph's top to the lowest glyph's bottom.
   */
  middleBaseline(top: number, height: number, lines = 1): number {
    const { maxAscent, maxDescent } = this.extent();
    return top + maxAscent + Math.trunc((height - maxAscent - maxDescent - this.lineHeight * (lines - 1)) / 2);
  }

  /** Returns the first line's baseline in a box, as the client places widget text with vertical alignment 0. */
  topBaseline(top: number): number {
    return top + this.extent().maxAscent;
  }

  /** The space between lines, which the client takes from the font's ascent when a widget sets none. */
  get lineHeight(): number {
    return this.ascent;
  }

  // how far the tallest glyph reaches above the baseline and the lowest below it
  private extent(): { maxAscent: number; maxDescent: number } {
    const glyphs = Object.values(this.metrics.glyphs);
    const highest = Math.min(...glyphs.filter((glyph) => glyph[2] !== 0).map((glyph) => glyph[4]));
    const lowest = Math.max(...glyphs.map((glyph) => glyph[4] + glyph[2]));
    return { maxAscent: this.ascent - highest, maxDescent: lowest - this.ascent };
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
        if (atlas !== null) {
          ctx.drawImage(atlas, atlasX, 0, width, height, pen + offsetX, y - this.ascent + offsetY, width, height);
        }
        pen += advance;
      }
    }
  }

  /**
   * Returns the atlas in the color, or null for the frame or so it takes to make. It's made from pixels rather than a
   * canvas, since Chrome reads a canvas-made image back from the GPU on every glyph it draws.
   */
  private tint(color: string): ImageBitmap | null {
    const tinted = this.tinted.get(color);
    if (tinted !== undefined) {
      return tinted;
    }
    this.tinted.set(color, null);
    this.mask ??= pixels(this.atlas);
    void createImageBitmap(colored(this.mask, color)).then((bitmap) => this.tinted.set(color, bitmap));
    return null;
  }
}

// the image's pixels, read once from a canvas
function pixels(image: ImageBitmap): ImageData {
  const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, image.width, image.height);
}

// the mask's alpha in the "#rrggbb" color
function colored(mask: ImageData, color: string): ImageData {
  const rgb = Number.parseInt(color.slice(1), 16);
  const out = new ImageData(mask.width, mask.height);
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = rgb >> 16;
    out.data[i + 1] = (rgb >> 8) & 0xff;
    out.data[i + 2] = rgb & 0xff;
    out.data[i + 3] = mask.data[i + 3]!;
  }
  return out;
}
