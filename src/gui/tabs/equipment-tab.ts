import type { Point } from "../../render/camera";
import type { EquipmentSlot } from "../../sim/combat/gear";
import type { Equipment } from "../../sim/combat/equipment";
import { ITEM_NAMES, type ItemKind } from "../../sim/items/items";
import { PALETTE } from "../../render/palette";
import { itemExamine } from "../../ui/menus/item-options";
import type { MenuOption } from "../../ui/menus/menu-options";
import { itemIcon } from "../gui-assets";
import { itemOutline } from "../item-outline";
import { drawItemTag, type InventoryTagsView } from "../overlays/inventory-tags";
import { fillTiled, type GuiCanvas } from "../gui-canvas";
import { drawQuantity } from "../item-quantity";
import type { FixedGear } from "./fixed-gear";
import type { Rect } from "./side-panel-layout";
import { EQUIPMENT_SPRITES, STONE_BUTTON_FIRST_SPRITE } from "../sprites";

// the slots' corners in the tab, from interface 387's widgets 15 to 25
const SLOTS: Readonly<Record<EquipmentSlot, Point>> = {
  head: { x: 77, y: 4 },
  cape: { x: 36, y: 43 },
  neck: { x: 77, y: 43 },
  ammo: { x: 118, y: 43 },
  weapon: { x: 21, y: 82 },
  body: { x: 77, y: 82 },
  shield: { x: 133, y: 82 },
  legs: { x: 77, y: 122 },
  hands: { x: 21, y: 162 },
  feet: { x: 77, y: 162 },
  ring: { x: 133, y: 162 },
};
const SLOT_SIZE = 36;
// client script 3282 draws the item a little in from the frame's corner, and the empty slot's icon centered
const ITEM_OFFSET = 2;
const EMPTY_ICON_OFFSET = 2;
// the lines behind the slots (387.9 to 387.13)
const LINES: readonly (Rect & { readonly vertical: boolean })[] = [
  { x: 77, y: 39, width: 36, height: 124, vertical: true },
  { x: 21, y: 118, width: 36, height: 45, vertical: true },
  { x: 133, y: 118, width: 36, height: 45, vertical: true },
  { x: 56, y: 81, width: 78, height: 36, vertical: false },
  { x: 71, y: 42, width: 48, height: 36, vertical: false },
];
// the footer's stone buttons and the icon on each (387.1 to 387.8), which the sim doesn't open
const BUTTONS: readonly { readonly x: number; readonly icon: Point; readonly name: string }[] = [
  { x: 7, icon: { x: 10, y: 210 }, name: "View equipment stats" },
  { x: 52, icon: { x: 56, y: 212 }, name: "View guide prices" },
  { x: 97, icon: { x: 99, y: 211 }, name: "View items kept on death" },
  { x: 142, icon: { x: 145, y: 211 }, name: "Call follower" },
];
const BUTTON = { y: 208, size: 40 };
const STONE_CORNER = 9;

/** What the tab shows a player wearing. */
export interface ShownEquipment {
  readonly equipment: Equipment;
  readonly fixed: FixedGear;
}

/** Draws the worn equipment tab in the side panel's content area, outlining the highlighted item if worn. */
export function drawEquipmentTab(
  canvas: GuiCanvas,
  content: Point,
  shown: ShownEquipment,
  { highlighted, tags }: { readonly highlighted: ItemKind | null; readonly tags: InventoryTagsView | null },
): void {
  const { ctx, assets } = canvas;
  const sprite = (id: number) => assets.sprites.get(id)!;
  for (const line of LINES) {
    const image = sprite(line.vertical ? EQUIPMENT_SPRITES.lineVertical : EQUIPMENT_SPRITES.lineHorizontal);
    fillTiled(ctx, image, { ...line, x: content.x + line.x, y: content.y + line.y });
  }
  for (const [slot, corner] of Object.entries(SLOTS) as [EquipmentSlot, Point][]) {
    const [x, y] = [content.x + corner.x, content.y + corner.y];
    ctx.drawImage(sprite(EQUIPMENT_SPRITES.slotFrame), x, y);
    const worn = wornIn(shown, slot);
    if (worn === null) {
      ctx.drawImage(sprite(EQUIPMENT_SPRITES.empty[slot]), x + EMPTY_ICON_OFFSET, y + EMPTY_ICON_OFFSET);
    } else {
      const image = itemIcon(assets, worn.kind, worn.quantity);
      if (worn.kind === highlighted) {
        ctx.drawImage(itemOutline(image, PALETTE.goodFood), x + ITEM_OFFSET - 1, y + ITEM_OFFSET - 1);
      }
      ctx.drawImage(image, x + ITEM_OFFSET, y + ITEM_OFFSET);
      if (slot === "ammo") {
        drawQuantity(canvas, worn.quantity, { x: x + ITEM_OFFSET, y: y + ITEM_OFFSET });
      }
      if (tags !== null) {
        drawItemTag(ctx, { item: worn.kind, image, at: { x: x + ITEM_OFFSET, y: y + ITEM_OFFSET } }, tags);
      }
    }
  }
  BUTTONS.forEach((button, i) => {
    drawStoneButton(canvas, {
      x: content.x + button.x,
      y: content.y + BUTTON.y,
      width: BUTTON.size,
      height: BUTTON.size,
    });
    ctx.drawImage(sprite(EQUIPMENT_SPRITES.buttonIcons[i]!), content.x + button.icon.x, content.y + button.icon.y);
  });
}

/** Returns the options of the slot or button under the point. A worn item's left click removes it, if the sim allows it. */
export function equipmentOptionsAt(content: Point, point: Point, shown: ShownEquipment): MenuOption[] {
  const button = BUTTONS.find((each) => inBox(content, point, { x: each.x, y: BUTTON.y }, BUTTON.size));
  if (button !== undefined) {
    return [{ action: button.name, target: null, command: null }];
  }
  const slot = equipmentSlotAt(content, point);
  const worn = slot === null ? null : wornIn(shown, slot);
  if (slot === null || worn === null) {
    return [];
  }
  if (shown.fixed[slot] !== undefined) {
    return [itemExamine(worn.kind)];
  }
  const target = { name: ITEM_NAMES[worn.kind], kind: "item" } as const;
  return [{ action: "Remove", target, command: { type: "remove", slot } }, itemExamine(worn.kind)];
}

function wornIn(
  { equipment, fixed }: ShownEquipment,
  slot: EquipmentSlot,
): { readonly kind: ItemKind; readonly quantity: number } | null {
  const kind = fixed[slot];
  return kind === undefined ? equipment.get(slot) : { kind, quantity: 1 };
}

/** Returns the equipment slot under the point in the tab, if any. */
export function equipmentSlotAt(content: Point, point: Point): EquipmentSlot | null {
  return (Object.keys(SLOTS) as EquipmentSlot[]).find((each) => inBox(content, point, SLOTS[each], SLOT_SIZE)) ?? null;
}

function inBox(content: Point, point: Point, corner: Point, size: number): boolean {
  const [x, y] = [point.x - content.x, point.y - content.y];
  return x >= corner.x && y >= corner.y && x < corner.x + size && y < corner.y + size;
}

/** Draws a stone button's four corners and its edges, with the center left open (client script 486). */
export function drawStoneButton({ ctx, assets }: GuiCanvas, { x, y, width, height }: Rect): void {
  const piece = (i: number) => assets.sprites.get(STONE_BUTTON_FIRST_SPRITE + i)!;
  const c = STONE_CORNER;
  const [farX, farY] = [width - c, height - c];
  [
    [0, 0],
    [farX, 0],
    [0, farY],
    [farX, farY],
  ].forEach(([dx, dy], i) => ctx.drawImage(piece(i), x + dx!, y + dy!));
  fillTiled(ctx, piece(4), { x, y: y + c, width: c, height: height - 2 * c });
  fillTiled(ctx, piece(5), { x: x + c, y, width: width - 2 * c, height: c });
  fillTiled(ctx, piece(6), { x: x + farX, y: y + c, width: c, height: height - 2 * c });
  fillTiled(ctx, piece(7), { x: x + c, y: y + farY, width: width - 2 * c, height: c });
}
