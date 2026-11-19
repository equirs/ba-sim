import type { ClientLayout } from "../render/view";
import type { Point } from "../render/camera";
import type { Game } from "../sim/game";
import type { ForcingItem } from "../sim/items";
import type { Player } from "../sim/player";
import type { ScrollerInterface } from "../sim/scroller-interfaces";
import type { MenuOption } from "../ui/menu-options";
import type { BitmapFont } from "./bitmap-font";
import { chatRuns } from "./chat-text";
import type { GuiCanvas, Size } from "./gui-canvas";
import { NOTE_LINES, TABLET_LINES } from "./scroller-interface-texts";
import { CLOSE_BUTTON_SPRITES } from "./sprites";
import { mainModalOrigin } from "./viewport";

/** An interface in the main modal slot over the game view: a note (222) or the stone tablet's overlay (748). */
export type MainModal =
  { readonly kind: "note"; readonly item: Exclude<ForcingItem, "stone-tablet"> } | { readonly kind: "tablet" };

interface Layout {
  /** The model widget drawn as an image the size of the slot. */
  readonly image: string;
  /** Each line's top-left by child, all the same size. */
  readonly lines: Readonly<Record<number, Point>>;
  readonly lineSize: Size;
  readonly font: "quill8" | "plain12";
  readonly color: string;
  readonly shadow: boolean;
  /** The close button's top-left. */
  readonly close: Point;
}

const CLOSE_SIZE: Size = { width: 26, height: 23 };

// from the widget dumps, in the slot: 222's lines are children 1 to 11, and 748's are 3 to 13 in a box centered 3 right
const LAYOUTS: Readonly<Record<MainModal["kind"], Layout>> = {
  note: {
    image: "222-0",
    lines: lineTops([54, 78, 102, 125, 147, 169, 191, 214, 235, 256, 278], 1, (child) => (child === 1 ? 69 : 70)),
    lineSize: { width: 340, height: 16 },
    font: "quill8",
    color: "#362407",
    shadow: false,
    close: { x: 414, y: 44 },
  },
  tablet: {
    image: "748-1-46830",
    lines: lineTops([9, 26, 43, 61, 79, 97, 115, 133, 151, 169, 187], 3, () => 61, 62),
    lineSize: { width: 394, height: 14 },
    font: "plain12",
    color: "#ffcc33",
    shadow: true,
    close: { x: 462, y: 32 },
  },
};

function lineTops(
  tops: readonly number[],
  firstChild: number,
  left: (child: number) => number,
  boxTop = 0,
): Record<number, Point> {
  return Object.fromEntries(tops.map((top, i) => [firstChild + i, { x: left(firstChild + i), y: boxTop + top }]));
}

/** Returns the scroller's open interface, which only the scroller sees. */
export function scrollerInterfaceOf(game: Game, player: Player): ScrollerInterface | null {
  const scroller = game.participants.some((seat) => seat.player === player && seat.scroller);
  return scroller ? game.schedule.interfaces.open : null;
}

export function mainModalOf(game: Game, player: Player): MainModal | null {
  const open = scrollerInterfaceOf(game, player);
  if (open?.kind !== "first" || open.item === null) {
    return null;
  }
  return open.item === "stone-tablet" ? { kind: "tablet" } : { kind: "note", item: open.item };
}

/** Draws the modal over the game view, with its close button lit under the pointer. */
export function drawMainModal(canvas: GuiCanvas, modal: MainModal, layout: ClientLayout, pointer: Point | null): void {
  const { ctx, assets, view } = canvas;
  const origin = mainModalOrigin(view, layout);
  const { image, lines, lineSize, font: fontName, color, shadow, close } = LAYOUTS[modal.kind];
  const font: BitmapFont = assets.fonts[fontName];
  ctx.drawImage(assets.widgets.get(image)!, origin.x, origin.y);
  const texts = modal.kind === "tablet" ? TABLET_LINES : NOTE_LINES[modal.item];
  for (const [child, text] of Object.entries(texts)) {
    const at = lines[Number(child)]!;
    const runs = chatRuns(text, color, false);
    const width = font.width(runs.map((run) => run.text).join(""));
    const x = origin.x + at.x + Math.trunc((lineSize.width - width) / 2);
    font.draw(ctx, runs, { x, y: font.topBaseline(origin.y + at.y) }, shadow);
  }
  const sprites = CLOSE_BUTTON_SPRITES[modal.kind];
  const lit = pointer !== null && overClose(modal, origin, pointer);
  ctx.drawImage(assets.sprites.get(lit ? sprites.lit : sprites.off)!, origin.x + close.x, origin.y + close.y);
}

/** Returns whether the modal takes clicks at the point: on its close button or an opaque pixel of its model. */
export function mainModalCovers(
  { assets, view }: Pick<GuiCanvas, "assets" | "view">,
  modal: MainModal,
  layout: ClientLayout,
  point: Point,
): boolean {
  const origin = mainModalOrigin(view, layout);
  const image = assets.widgets.get(LAYOUTS[modal.kind].image)!;
  return overClose(modal, origin, point) || opaqueAt(image, point.x - origin.x, point.y - origin.y);
}

/** Returns the modal's Close option on its close button. */
export function mainModalOptions(view: Size, modal: MainModal, layout: ClientLayout, point: Point): MenuOption[] {
  return overClose(modal, mainModalOrigin(view, layout), point)
    ? [{ action: "Close", target: null, command: { type: "close-interface" } }]
    : [];
}

function overClose(modal: MainModal, origin: Point, point: Point): boolean {
  const { close } = LAYOUTS[modal.kind];
  const x = point.x - origin.x - close.x;
  const y = point.y - origin.y - close.y;
  return x >= 0 && x < CLOSE_SIZE.width && y >= 0 && y < CLOSE_SIZE.height;
}

// each model image's pixels, read once to tell where the modal takes clicks
const pixels = new WeakMap<ImageBitmap, ImageData>();

function opaqueAt(image: ImageBitmap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
    return false;
  }
  let data = pixels.get(image);
  if (data === undefined) {
    const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    data = ctx.getImageData(0, 0, image.width, image.height);
    pixels.set(image, data);
  }
  return data.data[(Math.floor(y) * image.width + Math.floor(x)) * 4 + 3]! > 0;
}
