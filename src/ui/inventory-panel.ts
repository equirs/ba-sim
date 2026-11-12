import { heardItem } from "../sim/horn-calls";
import { ITEM_COLORS } from "../render/palette";
import type { DisplayOptions } from "../render/view";
import type { Timeline } from "../timeline";
import { INVENTORY_SIZE } from "../sim/inventory";
import { inventoryCall, ITEM_NAMES, type ItemKind } from "../sim/items";
import { ItemDrag } from "./item-drag";
import type { ItemSelection } from "./item-selection";
import { itemOptions } from "./item-options";

/**
 * A 4-column OSRS inventory whose clicks take each item's top option, e.g. dropping defender food, or destroying food
 * with shift. Items can be dragged to other slots, and clicks act on release as in the client.
 */
export class InventoryPanel {
  private readonly slots: HTMLButtonElement[];
  private readonly drag = new ItemDrag();
  private shown: string[] = [];

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
    private readonly display: DisplayOptions,
    private readonly selection: ItemSelection,
  ) {
    this.slots = Array.from({ length: INVENTORY_SIZE }, (_, slot) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "inventory__slot";
      button.addEventListener("pointerdown", (event) => this.press(event, slot));
      button.addEventListener("pointermove", (event) => this.drag.move(pointOf(event), event.timeStamp));
      button.addEventListener("pointerup", (event) => this.release(event));
      button.addEventListener("lostpointercapture", () => this.cancel());
      return button;
    });
    root.replaceChildren(...this.slots);
  }

  update(): void {
    const items = this.timeline.shownInventory;
    const called = this.display.highlightCalledFood
      ? inventoryCall(heardItem(this.timeline.game, this.timeline.player, this.display.callAlwaysVisible))
      : null;
    const isCalled = (item: ItemKind | null, slot: number) => item === called && slot !== this.selection.slot;
    const shown = items.map((item, slot) => `${item}:${isCalled(item, slot)}`);
    items.forEach((item, slot) => {
      if (this.shown[slot] !== shown[slot]) {
        this.paintSlot(this.slots[slot]!, item, isCalled(item, slot));
      }
    });
    this.shown = shown;
    const held = this.drag.held;
    this.slots.forEach((button, slot) => {
      const isHeld = slot === held?.slot;
      button.classList.toggle("inventory__slot--held", isHeld);
      button.classList.toggle("inventory__slot--selected", slot === this.selection.slot);
      button.style.translate = isHeld ? `${held.offset.x}px ${held.offset.y}px` : "";
    });
  }

  private press(event: PointerEvent, slot: number): void {
    if (event.button !== 0 || this.timeline.shownInventory[slot] === null) {
      return;
    }
    this.drag.press(slot, pointOf(event), event.timeStamp);
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  }

  private release(event: PointerEvent): void {
    const slot = this.slotUnder(event);
    const result = this.drag.release(slot, pointOf(event), event.timeStamp);
    if (result?.kind === "swap") {
      this.timeline.push({ type: "swap", from: result.from, to: result.to });
    } else if (result?.kind === "click" && slot !== null) {
      this.click(slot, event.shiftKey);
    }
  }

  // any click ends a selection, which the item clicked may then take up
  private click(slot: number, shift: boolean): void {
    const top = itemOptions(this.timeline.shownInventory, slot, shift, { slot: this.selection.slot })[0];
    this.selection.current = null;
    if (top !== undefined) {
      this.selection.choose(top, this.timeline.shownInventory);
      if (top.command !== null) {
        this.timeline.push(top.command);
      }
    }
  }

  // the slot under the pointer, other than a dragged one, which follows the pointer
  private slotUnder(event: PointerEvent): number | null {
    const dragged = this.drag.dragged?.slot;
    const under = document.elementsFromPoint(event.clientX, event.clientY);
    const index = this.slots.findIndex((button, slot) => slot !== dragged && under.includes(button));
    return index === -1 ? null : index;
  }

  // e.g. when the browser takes over the pointer
  private cancel(): void {
    this.drag.cancel();
  }

  private paintSlot(button: HTMLButtonElement, item: ItemKind | null, called: boolean): void {
    button.textContent = item === null ? "" : ITEM_NAMES[item];
    button.style.setProperty("--item-color", item === null ? "transparent" : ITEM_COLORS[item]);
    button.classList.toggle("inventory__slot--idle", item === null || item === "horn" || item === "healer-horn");
    button.classList.toggle("inventory__slot--called", called);
  }
}

function pointOf(event: PointerEvent): { x: number; y: number } {
  return { x: event.clientX, y: event.clientY };
}
