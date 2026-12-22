import type { Point } from "../../render/camera";
import type { Command } from "../../sim/commands/commands";
import type { MenuOption } from "../../ui/menus/menu-options";
import { UNSUPPORTED, type GuiCanvas } from "../gui-canvas";
import type { Rect } from "./side-panel-layout";
import { ACCOUNT_TAB_SPRITES as SPRITES } from "../sprites";

// interface 109's Account page from its widget dump, in pixels from the tab's top-left: the sub-tab bar (109.1), then
// the page's sections under it (109.28), each with a heading and a button whose icons sit 7 pixels in from each side
const WIDTH = 190;
const SUB_TABS = { top: 3, width: 60, pieceWidth: 20, iconTop: 5, lefts: [2, 65, 128] };
// the unpicked sub-tabs' black overlay, whose opacity a script sets (stand-in)
const SHADE_ALPHA = 0.5;
const PAGE_TOP = 32;
const TITLE = { text: "Account", top: PAGE_TOP + 1, height: 22 };
const HEADING_COLOR = "#ff981f";
const BUTTON = { width: 136, height: 32, backingInset: 2, iconInset: 7, iconTop: 5 };
const BUTTON_TEXT = "#f7f0df";
// both buttons that ask for the bank PIN open the same pad
const OPEN_PIN_PAD: Command = { type: "bond-pouch" };

interface Section {
  readonly heading: string;
  readonly headingTop: number;
  readonly buttons: readonly {
    readonly label: string;
    readonly top: number;
    readonly icon: number;
    readonly command?: Command;
  }[];
}

const SECTIONS: readonly Section[] = [
  {
    heading: "Membership",
    headingTop: PAGE_TOP + 24,
    buttons: [
      { label: "Open Store", top: PAGE_TOP + 44, icon: SPRITES.storeIcon },
      { label: "Bond Pouch", top: PAGE_TOP + 76, icon: SPRITES.bondIcon, command: OPEN_PIN_PAD },
    ],
  },
  {
    heading: "Inbox",
    headingTop: PAGE_TOP + 112,
    buttons: [{ label: "View Inbox", top: PAGE_TOP + 132, icon: SPRITES.inboxIcon }],
  },
  {
    heading: "Name",
    headingTop: PAGE_TOP + 168,
    buttons: [{ label: "Name Changer", top: PAGE_TOP + 188, icon: SPRITES.nameIcon, command: OPEN_PIN_PAD }],
  },
];
const BUTTON_LEFT = (WIDTH - BUTTON.width) >> 1;

/** Draws the Account Management tab's Account page at the content's top-left, with its unsupported buttons grayed. */
export function drawAccountTab(canvas: GuiCanvas, content: Point): void {
  const { ctx, assets } = canvas;
  const sprite = (id: number) => assets.sprites.get(id)!;
  SUB_TABS.lefts.forEach((left, i) => {
    const x = content.x + left;
    const y = content.y + SUB_TABS.top;
    const pieces = [SPRITES.subTabEdge, SPRITES.subTabMiddle, SPRITES.subTabEdge];
    pieces.forEach((piece, j) => drawPiece(canvas, sprite(piece), { x: x + j * SUB_TABS.pieceWidth, y }, j === 2));
    if (i > 0) {
      ctx.globalAlpha = SHADE_ALPHA;
      const shades = [SPRITES.shadeEdge, SPRITES.shadeMiddle, SPRITES.shadeEdge];
      shades.forEach((piece, j) => drawPiece(canvas, sprite(piece), { x: x + j * SUB_TABS.pieceWidth, y }, j === 2));
      ctx.globalAlpha = 1;
    }
    const icon = sprite(SPRITES.subTabIcons[i]!);
    ctx.drawImage(icon, x + ((SUB_TABS.width - icon.width) >> 1), content.y + SUB_TABS.iconTop);
  });
  centeredText(canvas, content, { text: TITLE.text, top: TITLE.top, font: "bold12" });
  for (const { heading, headingTop, buttons } of SECTIONS) {
    centeredText(canvas, content, { text: heading, top: headingTop, font: "plain12" });
    for (const button of buttons) {
      drawButton(canvas, content, button);
    }
  }
}

/** Returns the Account page's button option under the point. Unsupported buttons do nothing. */
export function accountOptionsAt(content: Point, point: Point): MenuOption[] {
  const button = SECTIONS.flatMap(({ buttons }) => buttons).find(({ top }) => within(buttonRect(content, top), point));
  return button === undefined ? [] : [{ action: button.label, target: null, command: button.command ?? null }];
}

function drawButton(
  canvas: GuiCanvas,
  content: Point,
  { label, top, icon, command }: Section["buttons"][number],
): void {
  const { ctx, assets } = canvas;
  const rect = buttonRect(content, top);
  ctx.save();
  if (command === undefined) {
    ctx.globalAlpha = UNSUPPORTED.alpha;
    ctx.filter = UNSUPPORTED.filter;
  }
  ctx.drawImage(assets.sprites.get(SPRITES.button)!, rect.x + BUTTON.backingInset, rect.y + BUTTON.backingInset);
  const image = assets.sprites.get(icon)!;
  ctx.drawImage(image, rect.x + BUTTON.iconInset, rect.y + BUTTON.iconTop);
  ctx.drawImage(image, rect.x + rect.width - BUTTON.iconInset - image.width, rect.y + BUTTON.iconTop);
  const font = assets.fonts.plain11;
  const x = rect.x + ((rect.width - font.width(label)) >> 1);
  font.draw(ctx, [{ text: label, color: BUTTON_TEXT }], { x, y: font.middleBaseline(rect.y, rect.height) }, true);
  ctx.restore();
}

// a heading, centered in the tab and in a heading's height from its top
function centeredText(
  canvas: GuiCanvas,
  content: Point,
  { text, top, font: name }: { readonly text: string; readonly top: number; readonly font: "bold12" | "plain12" },
): void {
  const font = canvas.assets.fonts[name];
  const x = content.x + ((WIDTH - font.width(text)) >> 1);
  const y = font.middleBaseline(content.y + top, TITLE.height);
  font.draw(canvas.ctx, [{ text, color: HEADING_COLOR }], { x, y }, true);
}

// a sub-tab piece, the right edge mirrored (stand-in: the dump doesn't show the widget's flip)
function drawPiece(canvas: GuiCanvas, image: ImageBitmap, { x, y }: Point, mirrored: boolean): void {
  const { ctx } = canvas;
  if (!mirrored) {
    ctx.drawImage(image, x, y);
    return;
  }
  ctx.save();
  ctx.translate(x + image.width, y);
  ctx.scale(-1, 1);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

function buttonRect(content: Point, top: number): Rect {
  return { x: content.x + BUTTON_LEFT, y: content.y + top, width: BUTTON.width, height: BUTTON.height };
}

function within(rect: Rect, point: Point): boolean {
  return point.x >= rect.x && point.x < rect.x + rect.width && point.y >= rect.y && point.y < rect.y + rect.height;
}
