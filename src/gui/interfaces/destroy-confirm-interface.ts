import type { Point } from "../../render/camera";
import { ITEM_NAMES, type ItemKind } from "../../sim/items/items";
import type { Command } from "../../sim/commands/commands";
import type { MenuOption } from "../../ui/menus/menu-options";
import { chatModalOrigin } from "../chat/chatbox";
import type { GuiCanvas, Size } from "../gui-canvas";
import { SPRITES } from "../sprites";

// Interface 584's layout, from its widgets and client scripts 814 and 815 (confirmdestroy_init and _setupbutton)
const MODAL_WIDTH = 479;
const TITLE = { text: "Are you sure you want to destroy this object?", height: 30, color: "#800000" };
const DECOR = { width: 57, top: 9, minTitleWidth: 330 };
const BUTTON = { width: 100, height: 40, modelWidth: 40 };
const BUTTONS = [
  { label: "Yes", yes: true, at: { x: 265, y: 20 }, model: "584-2" },
  { label: "No", yes: false, at: { x: 370, y: 20 }, model: "584-4" },
] as const;
const ICON_AT = { x: 25, y: 24 };
const NAME = { at: { x: 65, y: 24 }, height: 32 };
// the server sends 584.7's line under the item, per item
const NOTE = { top: 58, height: 38, color: "#000088" };
const NOTES: Partial<Record<ItemKind, string>> = { vial: "You can get another from the Healer dispenser." };
const BUTTON_TEXT = "#000000";
const HOVERED_BUTTON_TEXT = "#ffffff";
// a clicked button's text, in the hovered color (client script 1651)
const CLICKED_BUTTON_LABEL = "...";

/** Draws the destroy confirm (interface 584) in the chatbox for the item. */
export function drawDestroyConfirm(
  canvas: GuiCanvas,
  item: ItemKind,
  pointer: Point | null,
  clicks: readonly Command[],
): void {
  const { ctx, assets, view } = canvas;
  const origin = chatModalOrigin(view);
  const local = pointer === null ? null : { x: pointer.x - origin.x, y: pointer.y - origin.y };
  const quill = assets.fonts.quill8;
  const centered = (text: string, top: number, height: number, color: string) => {
    const x = origin.x + Math.trunc((MODAL_WIDTH - quill.width(text)) / 2);
    quill.draw(ctx, [{ text, color }], { x, y: quill.middleBaseline(origin.y + top, height) }, false);
  };
  centered(TITLE.text, 0, TITLE.height, TITLE.color);
  const titleWidth = Math.max(quill.width(TITLE.text), DECOR.minTitleWidth);
  const offset = Math.trunc((titleWidth + DECOR.width) / 2) + 5;
  const middle = (MODAL_WIDTH - DECOR.width) >> 1;
  ctx.drawImage(assets.sprites.get(SPRITES.swordDecorLeft)!, origin.x + middle - offset, origin.y + DECOR.top);
  ctx.drawImage(assets.sprites.get(SPRITES.swordDecorRight)!, origin.x + middle + offset, origin.y + DECOR.top);
  const answer = clicks.find((click) => click.type === "confirm-destroy")?.yes;
  for (const { label, yes, at, model } of BUTTONS) {
    ctx.drawImage(assets.widgets.get(model)!, origin.x + at.x, origin.y + at.y);
    const clicked = yes === answer;
    const color = clicked || within(local, at) ? HOVERED_BUTTON_TEXT : BUTTON_TEXT;
    const textAt = {
      x: origin.x + at.x + BUTTON.modelWidth,
      y: quill.middleBaseline(origin.y + at.y, BUTTON.height),
    };
    quill.draw(ctx, [{ text: clicked ? CLICKED_BUTTON_LABEL : label, color }], textAt, false);
  }
  ctx.drawImage(assets.items[item], origin.x + ICON_AT.x, origin.y + ICON_AT.y);
  const plain = assets.fonts.plain12;
  const nameY = plain.middleBaseline(origin.y + NAME.at.y, NAME.height);
  plain.draw(ctx, [{ text: ITEM_NAMES[item], color: BUTTON_TEXT }], { x: origin.x + NAME.at.x, y: nameY }, false);
  centered(NOTES[item] ?? "", NOTE.top, NOTE.height, NOTE.color);
}

// the keys that answer the confirm, from script 814 (the BA arena isn't the zone where 1 does nothing)
const YES_KEYS = "1Yy";
const NO_KEYS = "2Nn";

/** Returns the answer a key gives the confirm: true for Yes, false for No, or null for neither. */
export function destroyConfirmKey(key: string): boolean | null {
  if (key.length !== 1) {
    return null;
  }
  return YES_KEYS.includes(key) ? true : NO_KEYS.includes(key) ? false : null;
}

/** Returns the confirm's Yes or No option under a point in the view. */
export function destroyConfirmOptions(view: Size, point: Point): MenuOption[] {
  const origin = chatModalOrigin(view);
  const local = { x: point.x - origin.x, y: point.y - origin.y };
  const button = BUTTONS.find(({ at }) => within(local, at));
  return button === undefined
    ? []
    : [{ action: button.label, target: null, command: { type: "confirm-destroy", yes: button.yes } }];
}

function within(point: Point | null, at: Point): boolean {
  return (
    point !== null &&
    point.x >= at.x &&
    point.x < at.x + BUTTON.width &&
    point.y >= at.y &&
    point.y < at.y + BUTTON.height
  );
}
