import type { Point } from "../render/camera";
import type { TextRun } from "../render/text-run";
import type { GuiFont } from "./bitmap-font";
import type { FontName, GuiAssets, GuiFonts } from "./gui-assets";

/** A font that draws in the active art's font of its name. */
class SwitchedFont implements GuiFont {
  constructor(private readonly font: () => GuiFont) {}

  get ascent(): number {
    return this.font().ascent;
  }

  get lineHeight(): number {
    return this.font().lineHeight;
  }

  middleBaseline(top: number, height: number, lines?: number): number {
    return this.font().middleBaseline(top, height, lines);
  }

  topBaseline(top: number): number {
    return this.font().topBaseline(top);
  }

  textExtent(text: string): { maxAscent: number; maxDescent: number } {
    return this.font().textExtent(text);
  }

  inkWidth(text: string): number {
    return this.font().inkWidth(text);
  }

  width(text: string): number {
    return this.font().width(text);
  }

  draw(ctx: CanvasRenderingContext2D, runs: readonly TextRun[], pen: Point, shadow?: boolean): void {
    this.font().draw(ctx, runs, pen, shadow);
  }
}

/**
 * Holds the plain art and, once loaded, Jagex's, and gives the interface one set of assets that reads whichever is
 * active. Parts that keep a font (e.g. the right-click menu) switch with it.
 */
export class SwitchedAssets {
  /** Whether Jagex's art shows, when it has loaded. */
  useJagex = true;
  readonly assets: GuiAssets;
  private jagex: GuiAssets | null = null;

  constructor(private readonly plain: GuiAssets) {
    const active = () => this.active;
    const font = (name: FontName) => new SwitchedFont(() => active().fonts[name]);
    const fonts: GuiFonts = {
      plain11: font("plain11"),
      plain12: font("plain12"),
      bold12: font("bold12"),
      quill8: font("quill8"),
      barbarian: font("barbarian"),
      fairySmall: font("fairySmall"),
    };
    this.assets = {
      get kind() {
        return active().kind;
      },
      get sprites() {
        return active().sprites;
      },
      get items() {
        return active().items;
      },
      get selectedItems() {
        return active().selectedItems;
      },
      get variantIcons() {
        return active().variantIcons;
      },
      get frames() {
        return active().frames;
      },
      get minimaps() {
        return active().minimaps;
      },
      get widgets() {
        return active().widgets;
      },
      fonts,
      get skillIcons() {
        return active().skillIcons;
      },
    };
  }

  get hasJagex(): boolean {
    return this.jagex !== null;
  }

  loadJagex(assets: GuiAssets): void {
    this.jagex = assets;
  }

  private get active(): GuiAssets {
    return this.useJagex && this.jagex !== null ? this.jagex : this.plain;
  }
}
