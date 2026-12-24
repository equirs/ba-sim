import { FRAMED_SPRITES } from "../sprites";
import { GUI_ITEMS, WIDGET_MODELS, type FontName, type GuiAssets } from "../gui-assets";
import { PLAIN } from "./plain-colors";
import { PlainFont, type PlainFontStyle } from "./plain-font";
import { plainItems } from "./plain-items";
import { plainSprites } from "./plain-sprites";
import { plainWidgets } from "./plain-widgets";
import { FRAME_SIZES } from "./sprite-sizes";

// each client font's stand-in, with the client font's ascent
const FONTS: Readonly<Record<FontName, PlainFontStyle>> = {
  plain11: { css: "11px sans-serif", ascent: 10 },
  plain12: { css: "12px sans-serif", ascent: 12 },
  bold12: { css: "bold 12px sans-serif", ascent: 12 },
  quill8: { css: "bold 14px serif", ascent: 15 },
  barbarian: { css: "bold 15px serif", ascent: 25 },
  fairySmall: { css: "24px serif", ascent: 31 },
};
// the click cross's frames turn red halfway
const CROSS_RED_FROM = 4;

// the cross shrinks over its frames, and the map dots and marker are dots
function frames(name: keyof typeof FRAMED_SPRITES): ImageBitmap[] {
  const [id, count] = FRAMED_SPRITES[name];
  const [width, height] = FRAME_SIZES.get(id)!;
  return Array.from({ length: count }, (_, frame) => {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    if (name === "cross") {
      const inset = 2 + (frame % CROSS_RED_FROM);
      ctx.strokeStyle = frame < CROSS_RED_FROM ? PLAIN.lit : PLAIN.hurt;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(inset, inset);
      ctx.lineTo(width - inset, height - inset);
      ctx.moveTo(width - inset, inset);
      ctx.lineTo(inset, height - inset);
      ctx.stroke();
    } else {
      ctx.fillStyle = PLAIN.lit;
      ctx.fillRect(0, 0, width, height);
    }
    return canvas.transferToImageBitmap();
  });
}

/** Returns stand-ins for the client's art, drawn plainly, which any build can show. */
export function plainGuiAssets(): GuiAssets {
  const fonts = Object.fromEntries(
    Object.entries(FONTS).map(([name, style]) => [name, new PlainFont(style)]),
  ) as Record<FontName, PlainFont>;
  return {
    kind: "plain",
    sprites: plainSprites(),
    ...plainItems(GUI_ITEMS),
    variantIcons: new Map(),
    frames: { cross: frames("cross"), mapDots: frames("mapDots"), mapMarker: frames("mapMarker") },
    minimaps: new Map(),
    widgets: plainWidgets(WIDGET_MODELS),
    fonts,
    skillIcons: new Map(),
  };
}
