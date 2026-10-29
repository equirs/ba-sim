import type { GuiAssets } from "./gui-assets";

/** A size in client pixels, which are CSS pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** What each part of the interface draws with, and the size of the view it covers. */
export interface GuiCanvas {
  readonly ctx: CanvasRenderingContext2D;
  readonly assets: GuiAssets;
  readonly view: Size;
}
