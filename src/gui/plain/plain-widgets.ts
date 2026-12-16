import { LAUNCHER_COLUMNS } from "../interfaces/egg-launcher-layout";
import { PLAIN } from "./plain-colors";
import { WIDGET_BOXES } from "./widget-boxes";

type Ctx = OffscreenCanvasRenderingContext2D;
type Box = readonly [number, number, number, number];

const PORTRAIT_TEXT = "rgba(60, 40, 20, 0.35)";

// the stone tablet's overlay, which is stone rather than paper
const TABLET = "748-1-46830";

// the launcher's portraits by layer, each with its penance's name
const PORTRAITS = new Map(LAUNCHER_COLUMNS.map(({ portrait, target }) => [portrait, target.replace("-> ", "")]));
// the launcher's egg models by layer, with their egg
const EGGS = new Map(LAUNCHER_COLUMNS.flatMap(({ lines }) => lines.map(({ model, egg }) => [model, egg] as const)));

function paper(ctx: Ctx, [x, y, width, height]: Box, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = PLAIN.edge;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

function slot(ctx: Ctx, [x, y, width, height]: Box): void {
  ctx.fillStyle = PLAIN.button;
  ctx.fillRect(x, y, width, height);
}

function portrait(ctx: Ctx, [x, y, width, height]: Box, name: string): void {
  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PORTRAIT_TEXT;
  ctx.fillText(name, x + width / 2, y + height / 2, width);
}

function egg(ctx: Ctx, [x, y, width, height]: Box, color: string): void {
  ctx.beginPath();
  ctx.ellipse(x + width / 2, y + height / 2, width / 2 - 2, height / 2 - 3, 0, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

// what a widget shows: a launcher portrait or egg, an item model, or a paper over the game view
function paint(ctx: Ctx, name: string, box: Box): void {
  const layer = name.replace(/^495-/, "");
  const portraitName = name.startsWith("495-") ? PORTRAITS.get(layer) : undefined;
  const eggKind = name.startsWith("495-") ? EGGS.get(layer) : undefined;
  if (portraitName !== undefined) {
    portrait(ctx, box, portraitName);
  } else if (eggKind !== undefined) {
    egg(ctx, box, PLAIN.egg[eggKind]);
  } else if (box[2] < 100) {
    slot(ctx, box);
  } else {
    paper(ctx, box, name === TABLET ? PLAIN.stone : PLAIN.paper);
  }
}

/** Returns a stand-in for each model widget, covering the box its model covers so it takes the same clicks. */
export function plainWidgets(names: readonly string[]): Map<string, ImageBitmap> {
  return new Map(
    names.map((name) => {
      const { size, box } = WIDGET_BOXES[name]!;
      const canvas = new OffscreenCanvas(size[0], size[1]);
      paint(canvas.getContext("2d")!, name, box);
      return [name, canvas.transferToImageBitmap()] as const;
    }),
  );
}
