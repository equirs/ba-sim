import type { ClientLayout } from "../../render/view";
import type { Point } from "../../render/camera";
import type { Game } from "../../sim/game";
import { shownNuffsInterface } from "../../sim/items/nuffs-certificate";
import type { Player } from "../../sim/player/player";
import type { ScrollerInterface } from "../../sim/wave/scroller-interfaces";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { BitmapFont } from "../bitmap-font";
import { chatRuns } from "../chat/chat-text";
import type { GuiCanvas, Size } from "../gui-canvas";
import { LAYOUTS, modalTexts, type MainModal } from "./main-modal-layouts";
import { CLOSE_BUTTON_SPRITES } from "../sprites";
import { mainModalOrigin } from "../viewport";

/** Returns the scroller's open interface, which only the scroller sees. */
export function scrollerInterfaceOf(game: Game, player: Player): ScrollerInterface | null {
  const scroller = game.participants.some((seat) => seat.player === player && seat.scroller);
  return scroller ? game.schedule.interfaces.open : null;
}

/** Returns the modal the player sees: one of Nuff's interfaces, or else the scroller's open note or tablet. */
export function mainModalOf(game: Game, player: Player): MainModal | null {
  const nuffs = shownNuffsInterface(player, game.ticks);
  if (nuffs !== null) {
    return { kind: nuffs };
  }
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
  const { images, lines, color, shadow, close } = LAYOUTS[modal.kind];
  images.forEach((image) => ctx.drawImage(assets.widgets.get(image)!, origin.x, origin.y));
  for (const [child, text] of Object.entries(modalTexts(modal))) {
    const line = lines[Number(child)]!;
    const font: BitmapFont = assets.fonts[line.font];
    text.split("<br>").forEach((part, row) => {
      const runs = chatRuns(part, line.color ?? color, false);
      const width = font.width(runs.map((run) => run.text).join(""));
      const x = origin.x + line.x + (line.alignLeft ? 0 : Math.trunc((line.width - width) / 2));
      const top = origin.y + line.y + row * (line.lineHeight ?? font.lineHeight);
      font.draw(ctx, runs, { x, y: font.topBaseline(top) }, shadow);
    });
  }
  const sprites = CLOSE_BUTTON_SPRITES[modal.kind];
  const lit = pointer !== null && overClose(modal, origin, pointer);
  ctx.drawImage(assets.sprites.get(lit ? sprites.lit : sprites.off)!, origin.x + close.x, origin.y + close.y);
}

/** Returns whether the modal takes clicks at the point: on its close button or an opaque pixel of its models. */
export function mainModalCovers(
  { assets, view }: Pick<GuiCanvas, "assets" | "view">,
  modal: MainModal,
  layout: ClientLayout,
  point: Point,
): boolean {
  const origin = mainModalOrigin(view, layout);
  const images = LAYOUTS[modal.kind].images.map((image) => assets.widgets.get(image)!);
  return (
    overClose(modal, origin, point) || images.some((image) => opaqueAt(image, point.x - origin.x, point.y - origin.y))
  );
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
  return x >= 0 && x < close.width && y >= 0 && y < close.height;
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
